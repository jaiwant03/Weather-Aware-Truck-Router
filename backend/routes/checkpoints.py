"""
Checkpoint generation & coordinate/duration interpolation along route geometry.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from common.geo import cumulative_distances_miles, interpolate_coord


def _parse_departure(departure_time: str | datetime) -> datetime:
    if isinstance(departure_time, datetime):
        dt = departure_time
    else:
        cleaned = str(departure_time).strip()
        if cleaned.endswith("Z"):
            cleaned = cleaned[:-1] + "+00:00"
        dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _cumulative_durations_from_annotations(
    coords: list[list[float]],
    legs: list[dict[str, Any]],
    total_duration_seconds: float,
    cum_distances: list[float],
) -> tuple[list[float], str]:
    """
    Build per-vertex cumulative duration (seconds) using Mapbox leg annotations
    (`annotation.duration`) when available, falling back to distance-proportional
    duration if annotations are absent or mismatched.
    """
    n = len(coords)
    if n == 0:
        return [], "distance_proportional_fallback"
    if n == 1:
        return [0.0], "mapbox_segment_duration"

    seg_durations: list[float] = []
    for leg in legs or []:
        ann = leg.get("annotation") or {}
        durs = ann.get("duration")
        if isinstance(durs, list):
            seg_durations.extend(float(d) for d in durs)

    if len(seg_durations) == n - 1 and sum(seg_durations) > 0:
        cum = [0.0]
        running = 0.0
        for d in seg_durations:
            running += max(0.0, d)
            cum.append(running)
        return cum, "mapbox_segment_duration"

    total_dist = cum_distances[-1] if cum_distances else 0.0
    if total_dist <= 0:
        return [0.0 for _ in coords], "distance_proportional_fallback"
    return [total_duration_seconds * (d / total_dist) for d in cum_distances], "distance_proportional_fallback"


def generate_route_checkpoints(
    coordinates: list[list[float]],
    total_distance_miles: float,
    total_duration_seconds: float,
    departure_time: str | datetime,
    interval_miles: int = 25,
    legs: Optional[list[dict[str, Any]]] = None,
) -> list[dict[str, Any]]:
    """
    Generate interval checkpoints (10, 25, or 50 miles) plus explicit ORIGIN and
    DESTINATION checkpoints (including the final partial segment) along road geometry.
    """
    if not coordinates:
        return []

    dep_dt = _parse_departure(departure_time)
    cum_dist = cumulative_distances_miles(coordinates)
    geom_total_dist = cum_dist[-1] if cum_dist else 0.0
    route_dist = float(total_distance_miles) if total_distance_miles > 0 else geom_total_dist
    cum_dur, eta_method = _cumulative_durations_from_annotations(
        coordinates, legs or [], float(total_duration_seconds), cum_dist
    )

    scale = (route_dist / geom_total_dist) if geom_total_dist > 0 else 1.0
    scaled_cum_dist = [d * scale for d in cum_dist]

    target_distances: list[tuple[float, str]] = [(0.0, "ORIGIN")]
    d = float(interval_miles)
    while d < route_dist - 0.01:
        target_distances.append((d, "INTERVAL"))
        d += float(interval_miles)
    if route_dist > 0:
        target_distances.append((route_dist, "DESTINATION"))

    checkpoints: list[dict[str, Any]] = []
    vertex_idx = 0
    num_vertices = len(coordinates)
    prev_distance = 0.0

    for cp_idx, (target_d, cp_type) in enumerate(target_distances):
        if target_d <= 0.0 or num_vertices == 1:
            coord = [round(coordinates[0][0], 6), round(coordinates[0][1], 6)]
            elapsed_sec = 0.0
        elif target_d >= scaled_cum_dist[-1]:
            coord = [round(coordinates[-1][0], 6), round(coordinates[-1][1], 6)]
            elapsed_sec = cum_dur[-1]
        else:
            while vertex_idx < num_vertices - 2 and scaled_cum_dist[vertex_idx + 1] < target_d:
                vertex_idx += 1
            d_a = scaled_cum_dist[vertex_idx]
            d_b = scaled_cum_dist[vertex_idx + 1]
            span = d_b - d_a
            frac = ((target_d - d_a) / span) if span > 1e-9 else 0.0
            coord = interpolate_coord(coordinates[vertex_idx], coordinates[vertex_idx + 1], frac)
            dur_a = cum_dur[vertex_idx]
            dur_b = cum_dur[vertex_idx + 1]
            elapsed_sec = dur_a + (dur_b - dur_a) * max(0.0, min(1.0, frac))

        dist_from_prev = max(0.0, target_d - prev_distance)
        prev_distance = target_d
        arrival_dt = dep_dt + timedelta(seconds=elapsed_sec)

        checkpoints.append(
            {
                "index": cp_idx,
                "checkpoint_type": cp_type,
                "is_endpoint": cp_type in ("ORIGIN", "DESTINATION"),
                "distance_from_origin_miles": round(target_d, 2),
                "distance_from_previous_miles": round(dist_from_prev, 2),
                "elapsed_minutes": round(elapsed_sec / 60.0, 1),
                "estimated_arrival_time": arrival_dt.isoformat(),
                "eta_method": eta_method,
                "longitude": coord[0],
                "latitude": coord[1],
                "coordinates": coord,
            }
        )

    return checkpoints
