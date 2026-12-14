from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

from bson import ObjectId
from django.db import DatabaseError
from rest_framework.test import APIClient

from common.exceptions import ConfigurationError, ExternalAPIError


def test_routes_generate_validation_error():
    client = APIClient()
    resp = client.post("/api/routes/generate/", {"origin_name": "A"}, format="json")
    assert resp.status_code == 400
    assert resp.json()["code"] == "request_error"


def test_routes_generate_missing_mapbox_key(settings):
    settings.MAPBOX_ACCESS_TOKEN = ""
    client = APIClient()
    payload = {
        "origin_name": "Chicago, IL",
        "origin_coordinates": [-87.6298, 41.8781],
        "destination_name": "Indianapolis, IN",
        "destination_coordinates": [-86.1581, 39.7684],
        "departure_time": "2026-12-14T12:00:00Z",
        "load_weight_lb": 35000,
        "sampling_interval_miles": 25,
    }
    resp = client.post("/api/routes/generate/", payload, format="json")
    assert resp.status_code == 503
    assert resp.json()["code"] == "missing_mapbox_token"


@patch("routes.views.fetch_driving_routes")
def test_routes_generate_external_api_failure(mock_directions):
    mock_directions.side_effect = ExternalAPIError("Mapbox Directions", "Upstream timeout")
    client = APIClient()
    payload = {
        "origin_name": "Chicago, IL",
        "origin_coordinates": [-87.6298, 41.8781],
        "destination_name": "Indianapolis, IN",
        "destination_coordinates": [-86.1581, 39.7684],
        "departure_time": "2026-12-14T12:00:00Z",
        "load_weight_lb": 35000,
        "sampling_interval_miles": 25,
    }
    resp = client.post("/api/routes/generate/", payload, format="json")
    assert resp.status_code == 502
    assert "Mapbox Directions" in resp.json()["error"]


@patch("routes.views.Journey.objects.create")
@patch("routes.views.enrich_checkpoints_with_weather")
@patch("routes.views.fetch_driving_routes")
def test_routes_generate_mongodb_failure(mock_directions, mock_weather, mock_create):
    mock_directions.return_value = {
        "routes": [
            {
                "route_id": "route_1",
                "label": "Route 1",
                "distance_miles": 50.0,
                "duration_seconds": 3600.0,
                "duration_minutes": 60.0,
                "duration_display": "1h",
                "estimated_arrival_time": "2026-12-14T13:00:00+00:00",
                "geometry": {"type": "LineString", "coordinates": [[-87.6, 41.8], [-86.1, 39.7]]},
                "legs": [],
            }
        ],
        "alternatives_count": 1,
        "limitation_note": "Only 1 route returned.",
    }
    mock_weather.side_effect = lambda cps, forecast_hours=48: (
        [
            {
                **cp,
                "weather": {
                    "available": True,
                    "wind_mph": 12.0,
                    "rain_in_per_hr": 0.0,
                    "snow_in_per_hr": 0.0,
                    "forecast_time": "2026-12-14T12:00:00Z",
                },
                "hourly_forecast": [],
            }
            for cp in cps
        ],
        {
            "provider": "Open-Meteo",
            "forecast_horizon_hours": 48,
            "available_checkpoints": len(cps),
            "unavailable_checkpoints": 0,
            "retrieved_at": "2026-12-14T12:00:00Z",
            "errors": [],
        },
    )
    mock_create.side_effect = DatabaseError("MongoDB Atlas connection refused")

    client = APIClient()
    payload = {
        "origin_name": "Chicago, IL",
        "origin_coordinates": [-87.6298, 41.8781],
        "destination_name": "Indianapolis, IN",
        "destination_coordinates": [-86.1581, 39.7684],
        "departure_time": "2026-12-14T12:00:00Z",
        "load_weight_lb": 35000,
        "sampling_interval_miles": 25,
    }
    resp = client.post("/api/routes/generate/", payload, format="json")
    assert resp.status_code == 503
    assert resp.json()["code"] == "database_unavailable"


@patch("routes.views.Journey.objects.create")
@patch("routes.views.enrich_checkpoints_with_weather")
@patch("routes.views.fetch_driving_routes")
def test_routes_generate_success_persists_journey(mock_directions, mock_weather, mock_create):
    mock_directions.return_value = {
        "routes": [
            {
                "route_id": "route_1",
                "label": "Route 1",
                "distance_miles": 50.0,
                "duration_seconds": 3600.0,
                "duration_minutes": 60.0,
                "duration_display": "1h",
                "estimated_arrival_time": "2026-12-14T13:00:00+00:00",
                "geometry": {"type": "LineString", "coordinates": [[-87.6, 41.8], [-86.1, 39.7]]},
                "legs": [],
            }
        ],
        "alternatives_count": 1,
        "limitation_note": None,
    }
    mock_weather.side_effect = lambda cps, forecast_hours=48: (
        [
            {
                **cp,
                "weather": {
                    "available": True,
                    "wind_mph": 12.0,
                    "rain_in_per_hr": 0.0,
                    "snow_in_per_hr": 0.0,
                    "forecast_time": "2026-12-14T12:00:00Z",
                },
                "hourly_forecast": [],
            }
            for cp in cps
        ],
        {
            "provider": "Open-Meteo",
            "forecast_horizon_hours": 48,
            "available_checkpoints": len(cps),
            "unavailable_checkpoints": 0,
            "retrieved_at": "2026-12-14T12:00:00Z",
            "errors": [],
        },
    )

    fake_oid = ObjectId()

    def _fake_create(**kwargs):
        obj = MagicMock()
        obj.pk = fake_oid
        for k, v in kwargs.items():
            setattr(obj, k, v)
        obj.created_at = datetime(2026, 12, 14, 12, 0, tzinfo=timezone.utc)
        return obj

    mock_create.side_effect = _fake_create

    client = APIClient()
    payload = {
        "origin_name": "Chicago, IL",
        "origin_coordinates": [-87.6298, 41.8781],
        "destination_name": "Indianapolis, IN",
        "destination_coordinates": [-86.1581, 39.7684],
        "departure_time": "2026-12-14T12:00:00Z",
        "load_weight_lb": 35000,
        "sampling_interval_miles": 25,
    }
    resp = client.post("/api/routes/generate/", payload, format="json")
    assert resp.status_code == 201
    body = resp.json()
    assert body["id"] == str(fake_oid)
    assert body["recommendation"]["recommended_route_id"] == "route_1"
    assert mock_create.called
