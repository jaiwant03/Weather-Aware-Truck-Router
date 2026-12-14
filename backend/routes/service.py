"""
Mapbox Directions API Service.

Requests up to 3 actual driving route alternatives with full GeoJSON geometry
and per-segment duration/distance annotations. Never fabricates routes.
"""

import logging
from datetime import datetime, timedelta, timezone
from typing import Any

import requests
from django.conf import settings
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from common.exceptions import ConfigurationError, ExternalAPIError
from common.geo import format_duration_minutes

logger = logging.getLogger("spotter.routes")

MAPBOX_DIRECTIONS_URL = (
    "https://api.mapbox.com/directions/v5/mapbox/driving/"
    "{orig_lon},{orig_lat};{dest_lon},{dest_lat}"
)
METERS_PER_MILE = 1609.344


def _build_session() -> requests.Session:
    session = requests.Session()
    retry = Retry(
        total=2,
        backoff_factor=0.3,
        status_forcelist=(500, 502, 503, 504),
        allowed_methods=("GET",),
    )
    session.mount("https://", HTTPAdapter(max_retries=retry))
    return session


def fetch_driving_routes(
    origin_coords: list[float],
    destination_coords: list[float],
    departure_time: datetime,
) -> dict[str, Any]:
    """
    Fetch up to 3 alternative driving routes from Mapbox Directions API.
    origin_coords & destination_coords are [longitude, latitude].
    """
    token = getattr(settings, "MAPBOX_ACCESS_TOKEN", "")
    if not token:
        raise ConfigurationError(
            "MAPBOX_ACCESS_TOKEN is not configured on the server.",
            code="missing_mapbox_token",
        )

    url = MAPBOX_DIRECTIONS_URL.format(
        orig_lon=origin_coords[0],
        orig_lat=origin_coords[1],
        dest_lon=destination_coords[0],
        dest_lat=destination_coords[1],
    )
    params = {
        "access_token": token,
        "alternatives": "true",
        "geometries": "geojson",
        "overview": "full",
        "steps": "false",
        "annotations": "duration,distance",
    }

    session = _build_session()
    try:
        resp = session.get(url, params=params, timeout=15)
    except requests.RequestException as exc:
        logger.error("Mapbox Directions request failed: %s", exc.__class__.__name__)
        raise ExternalAPIError(
            service="Mapbox Directions",
            message="Failed to reach Mapbox Directions service.",
        ) from exc

    if resp.status_code == 401:
        raise ExternalAPIError(
            service="Mapbox Directions",
            message="Mapbox access token was rejected.",
        )
    if resp.status_code != 200:
        raise ExternalAPIError(
            service="Mapbox Directions",
            message=f"Mapbox Directions returned HTTP {resp.status_code}.",
        )

    payload = resp.json()
    if payload.get("code") != "Ok":
        raise ExternalAPIError(
            service="Mapbox Directions",
            message=payload.get("message") or "No driving routes found between locations.",
            status_code=422,
        )

    raw_routes = (payload.get("routes") or [])[:3]
    if not raw_routes:
        raise ExternalAPIError(
            service="Mapbox Directions",
            message="Mapbox Directions returned zero routes for this origin and destination.",
            status_code=422,
        )

    dep_utc = (
        departure_time.astimezone(timezone.utc)
        if departure_time.tzinfo
        else departure_time.replace(tzinfo=timezone.utc)
    )

    routes = []
    for idx, r in enumerate(raw_routes):
        distance_meters = float(r.get("distance", 0.0))
        duration_seconds = float(r.get("duration", 0.0))
        distance_miles = round(distance_meters / METERS_PER_MILE, 2)
        duration_minutes = round(duration_seconds / 60.0, 1)
        arrival_dt = dep_utc + timedelta(seconds=duration_seconds)
        geometry = r.get("geometry") or {"type": "LineString", "coordinates": []}

        routes.append(
            {
                "route_id": f"route_{idx + 1}",
                "label": f"Route {idx + 1}",
                "distance_miles": distance_miles,
                "duration_seconds": round(duration_seconds, 1),
                "duration_minutes": duration_minutes,
                "duration_display": format_duration_minutes(duration_minutes),
                "estimated_arrival_time": arrival_dt.isoformat(),
                "geometry": geometry,
                "legs": r.get("legs") or [],
            }
        )

    limitation_note = None
    if len(routes) < 3:
        limitation_note = (
            f"Mapbox Directions returned {len(routes)} distinct driving route(s) for this corridor "
            "(up to 3 requested). No synthetic routes were fabricated."
        )

    return {
        "routes": routes,
        "alternatives_count": len(routes),
        "limitation_note": limitation_note,
    }
