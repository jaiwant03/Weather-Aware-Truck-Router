"""
Mapbox Directions API Service with caching, intermediate-waypoint fallback for 3-route
generation, endpoint validation, and geometry overlap deduplication.
"""

import logging
import math
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import requests
from django.conf import settings
from django.core.cache import cache
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from common.exceptions import ConfigurationError, ExternalAPIError
from common.geo import format_duration_minutes, haversine_miles
from common.units import meters_to_miles

logger = logging.getLogger("spotter.routes")

MAPBOX_DIRECTIONS_BASE = "https://api.mapbox.com/directions/v5/mapbox/driving/"
ROUTE_CACHE_TTL = 900  # 15 minutes
MAX_WAYPOINT_ATTEMPTS = 3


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


def _sample_coords(coords: list[list[float]], num_samples: int = 25) -> list[list[float]]:
    if len(coords) <= num_samples:
        return coords
    step = (len(coords) - 1) / max(1, num_samples - 1)
    return [coords[int(round(i * step))] for i in range(num_samples)]


def _routes_are_similar(coords_a: list[list[float]], coords_b: list[list[float]], threshold_miles: float = 2.5) -> bool:
    """
    Determine whether two routes substantially overlap (>80% of sampled points of B
    lie within threshold_miles of any sampled point of A).
    """
    if not coords_a or not coords_b:
        return False
    samples_a = _sample_coords(coords_a, 30)
    samples_b = _sample_coords(coords_b, 25)
    close_count = 0
    for pt_b in samples_b:
        min_d = min(
            haversine_miles(pt_b[1], pt_b[0], pt_a[1], pt_a[0])
            for pt_a in samples_a
        )
        if min_d <= threshold_miles:
            close_count += 1
    return (close_count / len(samples_b)) >= 0.80


def _connects_endpoints(
    coords: list[list[float]],
    origin: list[float],
    destination: list[float],
    max_drift_miles: float = 10.0,
) -> bool:
    if len(coords) < 2:
        return False
    start_d = haversine_miles(origin[1], origin[0], coords[0][1], coords[0][0])
    end_d = haversine_miles(destination[1], destination[0], coords[-1][1], coords[-1][0])
    return start_d <= max_drift_miles and end_d <= max_drift_miles


def _candidate_waypoints(origin: list[float], destination: list[float]) -> list[list[float]]:
    """
    Generate lateral perpendicular waypoints around the corridor to discover genuine
    alternative highway corridors when Mapbox returns fewer than 3 alternatives.
    """
    dx = destination[0] - origin[0]
    dy = destination[1] - origin[1]
    length = math.hypot(dx, dy)
    if length < 0.05:
        return []

    px = -dy / length
    py = dx / length
    offset = max(0.15, min(1.1, length * 0.18))

    candidates = []
    for frac, sign in ((0.45, 1.0), (0.45, -1.0), (0.60, 1.0), (0.60, -1.0)):
        wx = origin[0] + dx * frac + px * offset * sign
        wy = origin[1] + dy * frac + py * offset * sign
        if -180.0 <= wx <= 180.0 and -85.0 <= wy <= 85.0:
            candidates.append([round(wx, 5), round(wy, 5)])
    return candidates[:MAX_WAYPOINT_ATTEMPTS]


def _call_mapbox_directions(
    session: requests.Session,
    token: str,
    waypoints: list[list[float]],
    alternatives: bool,
) -> list[dict[str, Any]]:
    coord_str = ";".join(f"{pt[0]},{pt[1]}" for pt in waypoints)
    url = f"{MAPBOX_DIRECTIONS_BASE}{coord_str}"
    params = {
        "access_token": token,
        "alternatives": "true" if alternatives else "false",
        "geometries": "geojson",
        "overview": "full",
        "steps": "false",
        "annotations": "duration,distance",
    }
    resp = session.get(url, params=params, timeout=10)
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
        return []
    return payload.get("routes") or []


def fetch_driving_routes(
    origin_coords: list[float],
    destination_coords: list[float],
    departure_time: datetime,
) -> dict[str, Any]:
    """
    Fetch up to 3 distinct, genuine driving route alternatives from Mapbox Directions API.
    Uses caching, intermediate-corridor waypoint discovery when < 3 routes are returned,
    endpoint validation, and geometry overlap deduplication.
    """
    token = getattr(settings, "MAPBOX_ACCESS_TOKEN", "")
    if not token:
        raise ConfigurationError(
            "MAPBOX_ACCESS_TOKEN is not configured on the server.",
            code="missing_mapbox_token",
        )

    cache_key = (
        f"mapbox:routes:v2:"
        f"{round(origin_coords[0], 4)}:{round(origin_coords[1], 4)}:"
        f"{round(destination_coords[0], 4)}:{round(destination_coords[1], 4)}"
    )
    cached_raw: Optional[list[dict[str, Any]]] = cache.get(cache_key)

    if cached_raw is None:
        session = _build_session()
        try:
            primary_raw = _call_mapbox_directions(
                session, token, [origin_coords, destination_coords], alternatives=True
            )
        except requests.RequestException as exc:
            logger.error("Mapbox Directions request failed: %s", exc.__class__.__name__)
            raise ExternalAPIError(
                service="Mapbox Directions",
                message="Failed to reach Mapbox Directions service.",
            ) from exc

        if not primary_raw:
            raise ExternalAPIError(
                service="Mapbox Directions",
                message="No driving routes found between the specified origin and destination.",
                status_code=422,
            )

        distinct_raw: list[dict[str, Any]] = []
        for candidate in primary_raw:
            coords = (candidate.get("geometry") or {}).get("coordinates") or []
            if not _connects_endpoints(coords, origin_coords, destination_coords):
                continue
            if any(
                _routes_are_similar(coords, (existing.get("geometry") or {}).get("coordinates") or [])
                for existing in distinct_raw
            ):
                continue
            distinct_raw.append(candidate)
            if len(distinct_raw) == 3:
                break

        if len(distinct_raw) < 3:
            candidates = _candidate_waypoints(origin_coords, destination_coords)
            if candidates:
                def _fetch_wp(wp: list[float]) -> list[dict[str, Any]]:
                    try:
                        return _call_mapbox_directions(
                            session, token, [origin_coords, wp, destination_coords], alternatives=False
                        )
                    except (requests.RequestException, ExternalAPIError):
                        return []

                with ThreadPoolExecutor(max_workers=min(3, len(candidates))) as pool:
                    wp_results = list(pool.map(_fetch_wp, candidates))

                for wp_routes in wp_results:
                    if len(distinct_raw) >= 3:
                        break
                    for candidate in wp_routes:
                        coords = (candidate.get("geometry") or {}).get("coordinates") or []
                        if not _connects_endpoints(coords, origin_coords, destination_coords):
                            continue
                        if any(
                            _routes_are_similar(
                                coords, (existing.get("geometry") or {}).get("coordinates") or []
                            )
                            for existing in distinct_raw
                        ):
                            continue
                        distinct_raw.append(candidate)
                        if len(distinct_raw) >= 3:
                            break

        cached_raw = distinct_raw[:3]
        if cached_raw:
            cache.set(cache_key, cached_raw, ROUTE_CACHE_TTL)

    if not cached_raw:
        raise ExternalAPIError(
            service="Mapbox Directions",
            message="Mapbox Directions returned zero valid routes for this corridor.",
            status_code=422,
        )

    dep_utc = (
        departure_time.astimezone(timezone.utc)
        if departure_time.tzinfo
        else departure_time.replace(tzinfo=timezone.utc)
    )

    routes = []
    for idx, r in enumerate(cached_raw):
        distance_meters = float(r.get("distance", 0.0))
        duration_seconds = float(r.get("duration", 0.0))
        distance_miles = round(meters_to_miles(distance_meters), 2)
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
