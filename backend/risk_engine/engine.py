"""
Weather Risk Engine & Distance-Weighted Route Aggregation.

Implements exact Spotter AI assessment thresholds for wind, rain, snow,
and load-dependent wind overrides.
"""

from typing import Any, Optional

RISK_LOW = "LOW"
RISK_MODERATE = "MODERATE"
RISK_HIGH = "HIGH"
RISK_SEVERE = "SEVERE"
RISK_NO_TRAVEL = "NO_TRAVEL"
RISK_UNKNOWN = "UNKNOWN"

RISK_SEVERITY_ORDER = {
    RISK_UNKNOWN: 0,
    RISK_LOW: 1,
    RISK_MODERATE: 2,
    RISK_HIGH: 3,
    RISK_SEVERE: 4,
    RISK_NO_TRAVEL: 5,
}

RISK_NUMERIC_SCORE = {
    RISK_LOW: 1.0,
    RISK_MODERATE: 2.0,
    RISK_HIGH: 3.0,
    RISK_SEVERE: 4.0,
    RISK_NO_TRAVEL: 5.0,
}


def classify_wind_risk(wind_mph: Optional[float], load_weight_lb: Optional[float] = None) -> str:
    """
    Classify wind risk (mph) with load-dependent overrides.

    Base thresholds:
    - < 25 mph: LOW
    - 25 to < 35 mph: MODERATE
    - 35 to < 45 mph: HIGH
    - 45 to < 55 mph: SEVERE
    - >= 55 mph: NO_TRAVEL

    Load rules:
    - Wind >= 55 mph: NO_TRAVEL for every load.
    - Wind 45-54 mph (45 <= w < 55) and load > 30,000 lb: NO_TRAVEL.
    - Wind 35-44 mph (35 <= w < 45) and load > 40,000 lb: SEVERE.
    """
    if wind_mph is None:
        return RISK_UNKNOWN

    w = float(wind_mph)
    if w >= 55.0:
        return RISK_NO_TRAVEL

    if 45.0 <= w < 55.0:
        if load_weight_lb is not None and float(load_weight_lb) > 30000.0:
            return RISK_NO_TRAVEL
        return RISK_SEVERE

    if 35.0 <= w < 45.0:
        if load_weight_lb is not None and float(load_weight_lb) > 40000.0:
            return RISK_SEVERE
        return RISK_HIGH

    if 25.0 <= w < 35.0:
        return RISK_MODERATE

    return RISK_LOW


def classify_rain_risk(rain_in_per_hr: Optional[float]) -> str:
    """
    Classify rainfall intensity risk (inches per hour).

    Thresholds:
    - < 0.10 in/hr: LOW
    - 0.10 to < 0.25 in/hr: MODERATE
    - 0.25 to < 0.50 in/hr: HIGH
    - 0.50 to 1.00 in/hr (inclusive): SEVERE
    - > 1.00 in/hr: NO_TRAVEL
    """
    if rain_in_per_hr is None:
        return RISK_UNKNOWN

    r = float(rain_in_per_hr)
    if r > 1.00:
        return RISK_NO_TRAVEL
    if 0.50 <= r <= 1.00:
        return RISK_SEVERE
    if 0.25 <= r < 0.50:
        return RISK_HIGH
    if 0.10 <= r < 0.25:
        return RISK_MODERATE
    return RISK_LOW


def classify_snow_risk(snow_in_per_hr: Optional[float]) -> str:
    """
    Classify snowfall intensity risk (inches per hour).

    Thresholds:
    - < 0.5 in/hr: LOW
    - 0.5 to < 1.0 in/hr: MODERATE
    - 1.0 to < 2.0 in/hr: HIGH
    - 2.0 to 3.0 in/hr (inclusive): SEVERE
    - > 3.0 in/hr: NO_TRAVEL
    """
    if snow_in_per_hr is None:
        return RISK_UNKNOWN

    s = float(snow_in_per_hr)
    if s > 3.0:
        return RISK_NO_TRAVEL
    if 2.0 <= s <= 3.0:
        return RISK_SEVERE
    if 1.0 <= s < 2.0:
        return RISK_HIGH
    if 0.5 <= s < 1.0:
        return RISK_MODERATE
    return RISK_LOW


def evaluate_checkpoint_risk(
    wind_mph: Optional[float],
    rain_in_per_hr: Optional[float],
    snow_in_per_hr: Optional[float],
    load_weight_lb: Optional[float] = None,
) -> dict[str, Any]:
    """
    Evaluate wind, rain, and snow risks independently and compute overall checkpoint risk.

    Missing weather data is NEVER classified as LOW.
    If all metrics are missing, overall_risk is UNKNOWN.
    If any metric is missing and known metrics are only LOW, overall_risk is UNKNOWN
    to avoid falsely labeling an unassessed checkpoint as safe.
    However, if a known metric is MODERATE or higher (especially NO_TRAVEL), that severity
    is preserved so NO_TRAVEL is never silently downgraded.
    """
    wind_risk = classify_wind_risk(wind_mph, load_weight_lb=load_weight_lb)
    rain_risk = classify_rain_risk(rain_in_per_hr)
    snow_risk = classify_snow_risk(snow_in_per_hr)

    individual = [wind_risk, rain_risk, snow_risk]
    known = [r for r in individual if r != RISK_UNKNOWN]
    has_missing = len(known) < 3

    if not known:
        overall = RISK_UNKNOWN
    else:
        highest_known = max(known, key=lambda r: RISK_SEVERITY_ORDER[r])
        if has_missing and RISK_SEVERITY_ORDER[highest_known] <= RISK_SEVERITY_ORDER[RISK_LOW]:
            overall = RISK_UNKNOWN
        else:
            overall = highest_known

    load_override_applied = False
    if wind_mph is not None and load_weight_lb is not None:
        w = float(wind_mph)
        lw = float(load_weight_lb)
        if (45.0 <= w < 55.0 and lw > 30000.0) or (35.0 <= w < 45.0 and lw > 40000.0):
            load_override_applied = True

    return {
        "wind_risk": wind_risk,
        "rain_risk": rain_risk,
        "snow_risk": snow_risk,
        "overall_risk": overall,
        "has_missing_data": has_missing,
        "load_override_applied": load_override_applied,
    }


def aggregate_route_risk(
    total_distance_miles: float,
    checkpoints: list[dict[str, Any]],
    load_weight_lb: Optional[float] = None,
) -> dict[str, Any]:
    """
    Aggregate checkpoint risks into route-level distance-weighted exposure.

    Method (Voronoi midpoint partitioning along [0, total_distance_miles]):
    - Sort checkpoints by distance_from_origin_miles.
    - Each checkpoint i owns the corridor segment from:
      start_i = 0.0 (if i == 0) else (d_{i-1} + d_i) / 2.0
      end_i   = total_distance_miles (if i == n-1) else (d_i + d_{i+1}) / 2.0
    - Segment lengths sum exactly to total_distance_miles with zero double-counting.
    - Missing/UNKNOWN checkpoints contribute to unassessed_miles rather than low_risk_miles.
    """
    total_dist = max(0.0, float(total_distance_miles))

    buckets = {
        RISK_LOW: 0.0,
        RISK_MODERATE: 0.0,
        RISK_HIGH: 0.0,
        RISK_SEVERE: 0.0,
        RISK_NO_TRAVEL: 0.0,
        RISK_UNKNOWN: 0.0,
    }

    if total_dist == 0.0 or not checkpoints:
        return {
            "total_distance_miles": round(total_dist, 2),
            "low_risk_miles": 0.0,
            "moderate_risk_miles": 0.0,
            "high_risk_miles": 0.0,
            "severe_risk_miles": 0.0,
            "no_travel_miles": 0.0,
            "unassessed_miles": round(total_dist, 2),
            "average_risk": None,
            "max_risk": RISK_UNKNOWN,
            "affected_checkpoints": 0,
            "total_checkpoints": len(checkpoints),
            "forecast_coverage_ratio": 0.0,
            "aggregation_method": "voronoi_midpoint_distance_weighted",
        }

    ordered = sorted(checkpoints, key=lambda cp: float(cp.get("distance_from_origin_miles", 0.0)))
    n = len(ordered)

    weighted_score_sum = 0.0
    assessed_miles = 0.0
    max_risk = RISK_UNKNOWN
    affected_checkpoints = 0

    for idx, cp in enumerate(ordered):
        d_curr = max(0.0, min(total_dist, float(cp.get("distance_from_origin_miles", 0.0))))
        if idx == 0:
            seg_start = 0.0
        else:
            d_prev = max(0.0, min(total_dist, float(ordered[idx - 1].get("distance_from_origin_miles", 0.0))))
            seg_start = (d_prev + d_curr) / 2.0

        if idx == n - 1:
            seg_end = total_dist
        else:
            d_next = max(0.0, min(total_dist, float(ordered[idx + 1].get("distance_from_origin_miles", 0.0))))
            seg_end = (d_curr + d_next) / 2.0

        seg_miles = max(0.0, seg_end - seg_start)

        risk_info = cp.get("risk")
        if not risk_info or "overall_risk" not in risk_info:
            weather = cp.get("weather") or {}
            risk_info = evaluate_checkpoint_risk(
                wind_mph=weather.get("wind_mph"),
                rain_in_per_hr=weather.get("rain_in_per_hr"),
                snow_in_per_hr=weather.get("snow_in_per_hr"),
                load_weight_lb=load_weight_lb,
            )
            cp["risk"] = risk_info

        cp["segment_miles"] = round(seg_miles, 2)
        overall = risk_info["overall_risk"]
        buckets[overall] = buckets.get(overall, 0.0) + seg_miles

        if overall != RISK_UNKNOWN:
            assessed_miles += seg_miles
            weighted_score_sum += RISK_NUMERIC_SCORE[overall] * seg_miles

        if RISK_SEVERITY_ORDER[overall] > RISK_SEVERITY_ORDER[max_risk]:
            max_risk = overall

        if RISK_SEVERITY_ORDER[overall] >= RISK_SEVERITY_ORDER[RISK_MODERATE]:
            affected_checkpoints += 1

    average_risk = round(weighted_score_sum / assessed_miles, 4) if assessed_miles > 0 else None
    coverage_ratio = round(assessed_miles / total_dist, 4) if total_dist > 0 else 0.0

    return {
        "total_distance_miles": round(total_dist, 2),
        "low_risk_miles": round(buckets[RISK_LOW], 2),
        "moderate_risk_miles": round(buckets[RISK_MODERATE], 2),
        "high_risk_miles": round(buckets[RISK_HIGH], 2),
        "severe_risk_miles": round(buckets[RISK_SEVERE], 2),
        "no_travel_miles": round(buckets[RISK_NO_TRAVEL], 2),
        "unassessed_miles": round(buckets[RISK_UNKNOWN], 2),
        "average_risk": average_risk,
        "max_risk": max_risk,
        "affected_checkpoints": affected_checkpoints,
        "total_checkpoints": n,
        "forecast_coverage_ratio": coverage_ratio,
        "aggregation_method": "voronoi_midpoint_distance_weighted",
    }
