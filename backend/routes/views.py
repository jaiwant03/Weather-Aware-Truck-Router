import logging
from datetime import timezone

from django.db import DatabaseError
from pymongo.errors import PyMongoError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import DatabaseUnavailableError, ExternalAPIError
from geocoding.service import search_places
from journeys.models import Journey
from journeys.serializers import JourneyDetailSerializer
from recommendations.engine import recommend_routes
from risk_engine.engine import aggregate_route_risk, evaluate_checkpoint_risk
from routes.checkpoints import generate_route_checkpoints
from routes.serializers import RouteGenerateSerializer
from routes.service import fetch_driving_routes
from weather.service import enrich_checkpoints_with_weather, fetch_hourly_forecasts_batch

logger = logging.getLogger("spotter.routes")


def _resolve_location(name: str, coords: list[float] | None, role: str) -> tuple[str, list[float]]:
    if coords and len(coords) == 2:
        return name, coords
    matches = search_places(name, limit=1)
    if not matches:
        raise ExternalAPIError(
            service="Mapbox Geocoding",
            message=f"Could not geocode {role} location '{name}'.",
            status_code=422,
        )
    top = matches[0]
    return top.get("place_name") or name, top["coordinates"]


class RouteGenerateView(APIView):
    """
    Orchestrate end-to-end weather-aware route planning:
    1. Resolve origin/destination coordinates
    2. Fetch up to 3 Mapbox driving routes
    3. Sample checkpoints at 10/25/50 mile intervals
    4. Fetch Open-Meteo 0-48h forecasts & match arrival timestamps
    5. Run Weather Risk Engine & distance-weighted aggregation
    6. Run Recommendation Engine
    7. Persist Journey in MongoDB Atlas
    """

    def post(self, request):
        serializer = RouteGenerateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        origin_name, origin_coords = _resolve_location(
            data["origin_name"], data.get("origin_coordinates"), "origin"
        )
        dest_name, dest_coords = _resolve_location(
            data["destination_name"], data.get("destination_coordinates"), "destination"
        )

        dep_dt = data["departure_time"]
        if dep_dt.tzinfo is None:
            dep_dt = dep_dt.replace(tzinfo=timezone.utc)
        else:
            dep_dt = dep_dt.astimezone(timezone.utc)

        load_weight = float(data["load_weight_lb"])
        interval_miles = int(data["sampling_interval_miles"])

        routing_result = fetch_driving_routes(
            origin_coords=origin_coords,
            destination_coords=dest_coords,
            departure_time=dep_dt,
        )

        processed_routes = []
        weather_meta_summary = {
            "provider": "Open-Meteo",
            "forecast_horizon_hours": 48,
            "available_checkpoints": 0,
            "unavailable_checkpoints": 0,
            "errors": [],
        }

        route_checkpoints = []
        all_cells = []
        for route in routing_result["routes"]:
            coords = (route.get("geometry") or {}).get("coordinates") or []
            checkpoints = generate_route_checkpoints(
                coordinates=coords,
                total_distance_miles=route["distance_miles"],
                total_duration_seconds=route["duration_seconds"],
                departure_time=dep_dt,
                interval_miles=interval_miles,
                legs=route.get("legs"),
            )
            route_checkpoints.append((route, checkpoints))
            for cp in checkpoints:
                all_cells.append((float(cp["latitude"]), float(cp["longitude"])))

        if all_cells:
            fetch_hourly_forecasts_batch(all_cells, forecast_hours=48)

        for route, checkpoints in route_checkpoints:
            enriched_cps, w_meta = enrich_checkpoints_with_weather(checkpoints, forecast_hours=48)
            weather_meta_summary["available_checkpoints"] += w_meta["available_checkpoints"]
            weather_meta_summary["unavailable_checkpoints"] += w_meta["unavailable_checkpoints"]
            weather_meta_summary["retrieved_at"] = w_meta["retrieved_at"]
            weather_meta_summary["errors"].extend(w_meta["errors"])

            for cp in enriched_cps:
                w = cp.get("weather") or {}
                cp["risk"] = evaluate_checkpoint_risk(
                    wind_mph=w.get("wind_mph"),
                    rain_in_per_hr=w.get("rain_in_per_hr"),
                    snow_in_per_hr=w.get("snow_in_per_hr"),
                    load_weight_lb=load_weight,
                )

            risk_summary = aggregate_route_risk(
                total_distance_miles=route["distance_miles"],
                checkpoints=enriched_cps,
                load_weight_lb=load_weight,
            )
            risk_summary["interval_checkpoints_count"] = sum(
                1 for cp in enriched_cps if cp.get("checkpoint_type") == "INTERVAL"
            )

            processed_routes.append(
                {
                    "route_id": route["route_id"],
                    "label": route["label"],
                    "distance_miles": route["distance_miles"],
                    "duration_seconds": route["duration_seconds"],
                    "duration_minutes": route["duration_minutes"],
                    "duration_display": route["duration_display"],
                    "estimated_arrival_time": route["estimated_arrival_time"],
                    "geometry": route["geometry"],
                    "checkpoints": enriched_cps,
                    "risk_summary": risk_summary,
                }
            )

        recommendation = recommend_routes(processed_routes)

        # Attach weather summary text to each route for UI convenience
        for r in processed_routes:
            rs = r["risk_summary"]
            r["weather_summary"] = (
                f"Max {rs['max_risk']} | "
                f"{rs['severe_risk_miles']:.1f} mi Severe, "
                f"{rs['high_risk_miles']:.1f} mi High, "
                f"{rs['moderate_risk_miles']:.1f} mi Mod"
            )

        try:
            journey = Journey.objects.create(
                origin_name=origin_name,
                origin_coordinates=origin_coords,
                destination_name=dest_name,
                destination_coordinates=dest_coords,
                departure_time=dep_dt,
                load_weight_lb=load_weight,
                sampling_interval_miles=interval_miles,
                alternatives_count=routing_result["alternatives_count"],
                limitation_note=routing_result["limitation_note"],
                routes=processed_routes,
                recommendation=recommendation,
                weather_metadata=weather_meta_summary,
            )
        except (DatabaseError, PyMongoError) as exc:
            logger.error("Failed to persist journey to MongoDB: %s", exc.__class__.__name__)
            raise DatabaseUnavailableError(
                "Route analysis succeeded, but persisting to MongoDB failed."
            ) from exc

        detail = JourneyDetailSerializer(journey)
        return Response(detail.data, status=status.HTTP_201_CREATED)
