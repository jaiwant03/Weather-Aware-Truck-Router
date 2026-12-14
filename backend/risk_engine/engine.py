"""
Weather Risk Engine & Consecutive-Segment Route Aggregation.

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


def classify_base_wind_risk(wind_mph: Optional[float]) -> str:
    """
    Base wind thresholds (mph):
    - < 25: LOW
    - 25 <= w < 35: MODERATE
    - 35 <= w < 45: HIGH
    - 45 <= w < 55: SEVERE
    - >= 55: NO_TRAVEL
    """
    if wind_mph is None:
        return RISK_UNKNOWN
    w = float(wind_mph)
    if w >= 55.0:
        return RISK_NO_TRAVEL
    if 45.0 <= w < 55.0:
        return RISK_SEVERE
    if 35.0 <= w < 45.0:
        return RISK_HIGH
    if 25.0 <= w < 35.0:
        return RISK_MODERATE
    return RISK_LOW


def classify_wind_risk(wind_mph: Optional[float], load_weight_lb: Optional[float] = None) -> str:
    """
    Classify wind risk (mph) with exact load-dependent overrides:
    - Rule 1: Wind >= 55 mph -> NO_TRAVEL for every load.
    - Rule 2: 45 <= Wind < 55 mph and load > 30,000 lb -> NO_TRAVEL (strict >).
    - Rule 3: 35 <= Wind < 45 mph and load > 40,000 lb -> at least SEVERE (strict >).
    """
    base = classify_base_wind_risk(wind_mph)
    if base == RISK_UNKNOWN:
        return RISK_UNKNOWN

    w = float(wind_mph)
    if w >= 55.0:
        return RISK_NO_TRAVEL
    if 45.0 <= w < 55.0 and load_weight_lb is not None and float(load_weight_lb) > 30000.0:
        return RISK_NO_TRAVEL
    if 35.0 <= w < 45.0 and load_weight_lb is not None and float(load_weight_lb) > 40000.0:
        return RISK_SEVERE
    return base


def classify_rain_risk(rain_in_per_hr: Optional[float]) -> str:
    """
    Classify rainfall intensity risk (inches per hour):
    - < 0.10: LOW
    - 0.10 <= r < 0.25: MODERATE
    - 0.25 <= r < 0.50: HIGH
    - 0.50 <= r <= 1.00: SEVERE
    - > 1.00: NO_TRAVEL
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
    Classify snowfall intensity risk (inches per hour):
    - < 0.5: LOW
    - 0.5 <= s < 1.0: MODERATE
    - 1.0 <= s < 2.0: HIGH
    - 2.0 <= s <= 3.0: SEVERE
    - > 3.0: NO_TRAVEL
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
    Evaluate wind, rain, and snow risks independently, compute base weather risk,
    apply load-based wind overrides, and return final checkpoint risk + explanation.
    Missing weather data is NEVER classified as LOW.
    """
    base_wind_risk = classify_base_wind_risk(wind_mph)
    load_wind_risk = classify_wind_risk(wind_mph, load_weight_lb=load_weight_lb)
    rain_risk = classify_rain_risk(rain_in_per_hr)
    snow_risk = classify_snow_risk(snow_in_per_hr)

    base_known = [r for r in (base_wind_risk, rain_risk, snow_risk) if r != RISK_UNKNOWN]
    has_missing = len(base_known) < 3

    if not base_known:
        base_weather_risk = RISK_UNKNOWN
    else:
        highest_base = max(base_known, key=lambda r: RISK_SEVERITY_ORDER[r])
        if has_missing and RISK_SEVERITY_ORDER[highest_base] <= RISK_SEVERITY_ORDER[RISK_LOW]:
            base_weather_risk = RISK_UNKNOWN
        else:
            base_weather_risk = highest_base

    # Final risk = max(base weather risk, load-adjusted wind risk)
    # Load rules never reduce an existing weather risk.
    if base_weather_risk == RISK_UNKNOWN and load_wind_risk == RISK_UNKNOWN:
        overall = RISK_UNKNOWN
    elif base_weather_risk == RISK_UNKNOWN:
        overall = load_wind_risk if RISK_SEVERITY_ORDER[load_wind_risk] > RISK_SEVERITY_ORDER[RISK_LOW] else RISK_UNKNOWN
    elif load_wind_risk == RISK_UNKNOWN:
        overall = base_weather_risk
    else:
        overall = max(
            (base_weather_risk, load_wind_risk),
            key=lambda r: RISK_SEVERITY_ORDER[r],
        )

    load_override_applied = (
        base_wind_risk != RISK_UNKNOWN
        and load_wind_risk != base_wind_risk
        and RISK_SEVERITY_ORDER[load_wind_risk] > RISK_SEVERITY_ORDER[base_wind_risk]
    )

    if overall == RISK_UNKNOWN:
        reason = "Incomplete or unavailable forecast data; cannot classify as safe."
    elif load_override_applied:
        reason = (
            f"Load override escalated wind risk from {base_wind_risk} to {load_wind_risk} "
            f"(wind {wind_mph:.1f} mph, load {int(load_weight_lb):,} lb)."
        )
    else:
        drivers = []
        if load_wind_risk == overall and wind_mph is not None:
            drivers.append(f"wind {wind_mph:.1f} mph")
        if rain_risk == overall and rain_in_per_hr is not None:
            drivers.append(f"rain {rain_in_per_hr:.2f} in/hr")
        if snow_risk == overall and snow_in_per_hr is not None:
            drivers.append(f"snow {snow_in_per_hr:.2f} in/hr")
        reason = (
            f"Classified {overall} driven by {', '.join(drivers)}."
            if drivers
            else f"Classified {overall}."
        )

    return {
        "wind_risk": load_wind_risk,
        "base_wind_risk": base_wind_risk,
        "rain_risk": rain_risk,
        "snow_risk": snow_risk,
        "base_weather_risk": base_weather_risk,
        "overall_risk": overall,
        "has_missing_data": has_missing,
        "load_override_applied": load_override_applied,
        "risk_reason": reason,
    }


def _segment_risk(risk_a: str, risk_b: str) -> str:
    """
    Conservative consecutive-segment risk:
    - If either endpoint is NO_TRAVEL, segment is NO_TRAVEL (never downgraded).
    - If either endpoint is UNKNOWN (missing data), segment is UNKNOWN.
    - Otherwise, higher risk of the two endpoints.
    """
    if risk_a == RISK_NO_TRAVEL or risk_b == RISK_NO_TRAVEL:
        return RISK_NO_TRAVEL
    if risk_a == RISK_UNKNOWN or risk_b == RISK_UNKNOWN:
        return RISK_UNKNOWN
    return risk_a if RISK_SEVERITY_ORDER[risk_a] >= RISK_SEVERITY_ORDER[risk_b] else risk_b


def aggregate_route_risk(
    total_distance_miles: float,
    checkpoints: list[dict[str, Any]],
    load_weight_lb: Optional[float] = None,
) -> dict[str, Any]:
    """
    Aggregate checkpoint risks into route-level exposure using consecutive road segments
    between checkpoints:
    - Segment i connects checkpoint i to checkpoint i+1 with exact length (d_{i+1} - d_i).
    - Segment risk = max(risk_i, risk_{i+1}) (conservative; UNKNOWN if data missing).
    - Final partial segment uses its actual distance, never the full sampling interval.
    - Full floating-point precision is preserved internally for average_risk_raw.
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
            "average_risk_raw": None,
            "average_risk_complete": False,
            "max_risk": RISK_UNKNOWN,
            "affected_checkpoints": 0,
            "total_checkpoints": len(checkpoints),
            "forecast_coverage_ratio": 0.0,
            "aggregation_method": "consecutive_segment_max_endpoint",
        }

    ordered = sorted(checkpoints, key=lambda cp: float(cp.get("distance_from_origin_miles", 0.0)))
    for cp in ordered:
        if not cp.get("risk") or "overall_risk" not in cp["risk"]:
            weather = cp.get("weather") or {}
            cp["risk"] = evaluate_checkpoint_risk(
                wind_mph=weather.get("wind_mph"),
                rain_in_per_hr=weather.get("rain_in_per_hr"),
                snow_in_per_hr=weather.get("snow_in_per_hr"),
                load_weight_lb=load_weight_lb,
            )

    max_risk = RISK_UNKNOWN
    affected_checkpoints = 0
    for cp in ordered:
        overall = cp["risk"]["overall_risk"]
        if RISK_SEVERITY_ORDER[overall] > RISK_SEVERITY_ORDER[max_risk]:
            max_risk = overall
        if RISK_SEVERITY_ORDER[overall] >= RISK_SEVERITY_ORDER[RISK_MODERATE]:
            affected_checkpoints += 1

    if len(ordered) == 1:
        seg_risk = ordered[0]["risk"]["overall_risk"]
        buckets[seg_risk] = total_dist
    else:
        # Handle any leading gap if first checkpoint > 0
        first_d = max(0.0, min(total_dist, float(ordered[0].get("distance_from_origin_miles", 0.0))))
        if first_d > 0.0:
            buckets[ordered[0]["risk"]["overall_risk"]] += first_d

        for idx in range(len(ordered) - 1):
            d_a = max(0.0, min(total_dist, float(ordered[idx].get("distance_from_origin_miles", 0.0))))
            d_b = max(0.0, min(total_dist, float(ordered[idx + 1].get("distance_from_origin_miles", 0.0))))
            seg_miles = max(0.0, d_b - d_a)
            seg_risk = _segment_risk(
                ordered[idx]["risk"]["overall_risk"],
                ordered[idx + 1]["risk"]["overall_risk"],
            )
            buckets[seg_risk] += seg_miles

        # Handle any trailing gap if last checkpoint < total_dist
        last_d = max(0.0, min(total_dist, float(ordered[-1].get("distance_from_origin_miles", 0.0))))
        if last_d < total_dist:
            buckets[ordered[-1]["risk"]["overall_risk"]] += (total_dist - last_d)

    assessed_miles = (
        buckets[RISK_LOW]
        + buckets[RISK_MODERATE]
        + buckets[RISK_HIGH]
        + buckets[RISK_SEVERE]
        + buckets[RISK_NO_TRAVEL]
    )
    weighted_sum = (
        buckets[RISK_LOW] * 1.0
        + buckets[RISK_MODERATE] * 2.0
        + buckets[RISK_HIGH] * 3.0
        + buckets[RISK_SEVERE] * 4.0
        + buckets[RISK_NO_TRAVEL] * 5.0
    )

    avg_raw = (weighted_sum / assessed_miles) if assessed_miles > 0 else None
    coverage_ratio = (assessed_miles / total_dist) if total_dist > 0 else 0.0
    avg_complete = buckets[RISK_UNKNOWN] == 0.0 and assessed_miles > 0

    return {
        "total_distance_miles": round(total_dist, 2),
        "low_risk_miles": round(buckets[RISK_LOW], 2),
        "moderate_risk_miles": round(buckets[RISK_MODERATE], 2),
        "high_risk_miles": round(buckets[RISK_HIGH], 2),
        "severe_risk_miles": round(buckets[RISK_SEVERE], 2),
        "no_travel_miles": round(buckets[RISK_NO_TRAVEL], 2),
        "unassessed_miles": round(buckets[RISK_UNKNOWN], 2),
        "average_risk": round(avg_raw, 4) if avg_raw is not None else None,
        "average_risk_raw": avg_raw,
        "average_risk_complete": avg_complete,
        "max_risk": max_risk,
        "affected_checkpoints": affected_checkpoints,
        "total_checkpoints": len(ordered),
        "forecast_coverage_ratio": round(coverage_ratio, 4),
        "aggregation_method": "consecutive_segment_max_endpoint",
    }
