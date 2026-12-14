import logging
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from bson.errors import InvalidId
from django.db import DatabaseError
from pymongo.errors import PyMongoError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import DatabaseUnavailableError, ResourceNotFoundError
from journeys.models import Journey
from journeys.serializers import JourneyDetailSerializer, JourneyListSerializer
from risk_engine.engine import evaluate_checkpoint_risk

logger = logging.getLogger("spotter.journeys")


def _get_journey_or_404(journey_id: str) -> Journey:
    try:
        oid = ObjectId(journey_id)
    except (InvalidId, TypeError) as exc:
        raise ResourceNotFoundError("Invalid journey identifier.") from exc

    try:
        journey = Journey.objects.filter(pk=oid).first()
    except (DatabaseError, PyMongoError) as exc:
        logger.error("MongoDB read failed: %s", exc.__class__.__name__)
        raise DatabaseUnavailableError("Unable to retrieve journey from database.") from exc

    if journey is None:
        raise ResourceNotFoundError("Journey not found.")
    return journey


class JourneyListView(APIView):
    """List saved journeys from MongoDB ordered by newest first."""

    def get(self, request):
        try:
            limit = min(int(request.query_params.get("limit", 25)), 100)
        except ValueError:
            limit = 25

        try:
            qs = Journey.objects.order_by("-created_at")[:limit]
            serializer = JourneyListSerializer(qs, many=True)
            return Response({"journeys": serializer.data, "count": len(serializer.data)})
        except (DatabaseError, PyMongoError) as exc:
            logger.error("MongoDB list failed: %s", exc.__class__.__name__)
            raise DatabaseUnavailableError("Unable to query journeys from database.") from exc


class JourneyDetailView(APIView):
    """Retrieve or delete a specific journey by ID."""

    def get(self, request, journey_id):
        journey = _get_journey_or_404(journey_id)
        serializer = JourneyDetailSerializer(journey)
        return Response(serializer.data)

    def delete(self, request, journey_id):
        journey = _get_journey_or_404(journey_id)
        try:
            journey.delete()
        except (DatabaseError, PyMongoError) as exc:
            logger.error("MongoDB delete failed: %s", exc.__class__.__name__)
            raise DatabaseUnavailableError("Unable to delete journey from database.") from exc
        return Response({"deleted": True, "id": journey_id}, status=status.HTTP_200_OK)


class JourneyForecastView(APIView):
    """
    Return 0-48h forecast timeline for a saved journey, optionally filtered to
    a specific forecast hour offset (`?hour=0..48`) or route (`?route_id=route_1`).
    """

    def get(self, request, journey_id):
        journey = _get_journey_or_404(journey_id)
        hour_param = request.query_params.get("hour")
        route_filter = request.query_params.get("route_id")

        dep = journey.departure_time
        if dep.tzinfo is None:
            dep = dep.replace(tzinfo=timezone.utc)
        dep_utc = dep.astimezone(timezone.utc)

        target_hour = None
        if hour_param is not None:
            try:
                target_hour = max(0, min(48, int(hour_param)))
            except ValueError:
                target_hour = 0

        routes_payload = []
        for route in journey.routes or []:
            if route_filter and route.get("route_id") != route_filter:
                continue

            checkpoints_slice = []
            for cp in route.get("checkpoints") or []:
                hourly = cp.get("hourly_forecast") or []
                selected = None
                if target_hour is not None and hourly:
                    target_dt = dep_utc + timedelta(hours=target_hour)
                    best = None
                    best_diff = float("inf")
                    for rec in hourly:
                        rec_str = rec["time"]
                        if rec_str.endswith("Z"):
                            rec_str = rec_str[:-1] + "+00:00"
                        rec_dt = datetime.fromisoformat(rec_str)
                        diff = abs((rec_dt - target_dt).total_seconds())
                        if diff < best_diff:
                            best_diff = diff
                            best = rec
                    if best is not None and best_diff <= 5400:
                        risk = evaluate_checkpoint_risk(
                            wind_mph=best.get("wind_mph"),
                            rain_in_per_hr=best.get("rain_in_per_hr"),
                            snow_in_per_hr=best.get("snow_in_per_hr"),
                            load_weight_lb=journey.load_weight_lb,
                        )
                        selected = {**best, "available": True, "risk": risk}
                    else:
                        selected = {
                            "available": False,
                            "time": None,
                            "wind_mph": None,
                            "rain_in_per_hr": None,
                            "snow_in_per_hr": None,
                            "risk": evaluate_checkpoint_risk(None, None, None, journey.load_weight_lb),
                        }
                else:
                    selected = {
                        **(cp.get("weather") or {}),
                        "risk": cp.get("risk"),
                    }

                checkpoints_slice.append(
                    {
                        "index": cp.get("index"),
                        "checkpoint_type": cp.get("checkpoint_type"),
                        "distance_from_origin_miles": cp.get("distance_from_origin_miles"),
                        "coordinates": cp.get("coordinates"),
                        "forecast": selected,
                        "hourly_forecast": hourly if target_hour is None else None,
                    }
                )

            routes_payload.append(
                {
                    "route_id": route.get("route_id"),
                    "label": route.get("label"),
                    "checkpoints": checkpoints_slice,
                }
            )

        return Response(
            {
                "journey_id": str(journey.pk),
                "departure_time": dep_utc.isoformat(),
                "forecast_hour": target_hour,
                "forecast_timestamp": (
                    (dep_utc + timedelta(hours=target_hour)).isoformat()
                    if target_hour is not None
                    else None
                ),
                "routes": routes_payload,
            }
        )
