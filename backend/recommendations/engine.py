"""
Route Recommendation Engine.

Implements strict Spotter AI safety-first lexicographical priority:
1. Exclude routes containing NO_TRAVEL segments from safe recommendations.
2. Exclude routes with incomplete essential weather coverage from safe recommendations.
3. Rank eligible routes lexicographically by:
   (severe_miles, high_miles, average_risk, duration_seconds)
"""

from typing import Any


def _is_eligible_safe(route: dict[str, Any]) -> bool:
    rs = route.get("risk_summary") or {}
    no_travel = float(rs.get("no_travel_miles", 0.0))
    unassessed = float(rs.get("unassessed_miles", 0.0))
    coverage = float(rs.get("forecast_coverage_ratio", 0.0))
    return no_travel == 0.0 and unassessed == 0.0 and coverage >= 0.9999


def _route_sort_key(route: dict[str, Any]) -> tuple:
    rs = route.get("risk_summary") or {}
    eligible = _is_eligible_safe(route)
    no_travel = float(rs.get("no_travel_miles", 0.0))
    severe = float(rs.get("severe_risk_miles", 0.0))
    high = float(rs.get("high_risk_miles", 0.0))
    avg_raw = rs.get("average_risk_raw")
    if avg_raw is None:
        avg_raw = rs.get("average_risk")
    avg_val = float(avg_raw) if avg_raw is not None else float("inf")
    dur_sec = float(route.get("duration_seconds", 0.0))

    return (
        0 if eligible else 1,
        1 if no_travel > 0 else 0,
        severe,
        high,
        avg_val,
        dur_sec,
    )


def recommend_routes(routes: list[dict[str, Any]]) -> dict[str, Any]:
    """
    Rank route alternatives and produce a safety-first recommendation summary.
    """
    if not routes:
        return {
            "recommended_route_id": None,
            "safe_route_available": False,
            "confidence": "LOW",
            "ranking_explanation": "No driving routes were provided for evaluation.",
            "reasons": [],
            "safety_warnings": ["No route alternatives available to evaluate."],
            "no_travel_routes": [],
            "route_comparison": [],
        }

    ranked = sorted(routes, key=_route_sort_key)
    eligible = [r for r in ranked if _is_eligible_safe(r)]
    blocked = [
        r for r in ranked
        if float((r.get("risk_summary") or {}).get("no_travel_miles", 0.0)) > 0.0
    ]
    incomplete = [
        r for r in ranked
        if float((r.get("risk_summary") or {}).get("unassessed_miles", 0.0)) > 0.0
        or float((r.get("risk_summary") or {}).get("forecast_coverage_ratio", 0.0)) < 0.9999
    ]

    safety_warnings: list[str] = []
    reasons: list[str] = []

    for r in blocked:
        rs = r.get("risk_summary") or {}
        label = r.get("label") or r.get("route_id")
        safety_warnings.append(
            f"{label} contains {rs.get('no_travel_miles', 0.0):.2f} NO_TRAVEL miles "
            "and is excluded from safe recommendations."
        )

    if incomplete:
        safety_warnings.append(
            f"{len(incomplete)} route(s) have incomplete weather forecast coverage "
            "and cannot be recommended as safe."
        )

    if not eligible:
        confidence = "LOW"
        if blocked:
            ranking_explanation = (
                "No safe route available for the selected departure time and load weight. "
                "Consider changing the departure time or reviewing the truck load weight."
            )
            safety_warnings.insert(
                0,
                "No safe route available for the selected departure time and load weight. "
                "Try adjusting your departure time or reviewing your load weight.",
            )
        else:
            ranking_explanation = (
                "No route has complete weather forecast coverage for safe recommendation. "
                "Adjust departure time within the 48-hour forecast window and retry."
            )
        recommended_id = None
        safe_available = False
    else:
        best = eligible[0]
        recommended_id = best.get("route_id")
        safe_available = True
        confidence = "HIGH"
        best_rs = best.get("risk_summary") or {}
        best_label = best.get("label") or recommended_id

        reasons.append(
            f"100% weather coverage with zero NO_TRAVEL exposure across "
            f"{best.get('distance_miles', 0):.1f} miles."
        )
        reasons.append(
            f"Severe: {best_rs.get('severe_risk_miles', 0):.2f} mi, "
            f"High: {best_rs.get('high_risk_miles', 0):.2f} mi, "
            f"Distance-weighted avg risk: {best_rs.get('average_risk', 0):.2f}."
        )

        if len(eligible) > 1:
            runner_up = eligible[1]
            ru_rs = runner_up.get("risk_summary") or {}
            ru_label = runner_up.get("label") or runner_up.get("route_id")
            if float(best_rs.get("severe_risk_miles", 0.0)) < float(ru_rs.get("severe_risk_miles", 0.0)):
                reasons.append(
                    f"Selected over {ru_label} due to fewer Severe miles "
                    f"({best_rs.get('severe_risk_miles', 0):.2f} vs {ru_rs.get('severe_risk_miles', 0):.2f})."
                )
            elif float(best_rs.get("high_risk_miles", 0.0)) < float(ru_rs.get("high_risk_miles", 0.0)):
                reasons.append(
                    f"Selected over {ru_label} due to fewer High miles "
                    f"({best_rs.get('high_risk_miles', 0):.2f} vs {ru_rs.get('high_risk_miles', 0):.2f})."
                )
            elif (best_rs.get("average_risk_raw") or float("inf")) < (
                ru_rs.get("average_risk_raw") or float("inf")
            ):
                reasons.append(
                    f"Selected over {ru_label} due to lower average risk "
                    f"({best_rs.get('average_risk')} vs {ru_rs.get('average_risk')})."
                )
            else:
                reasons.append(
                    f"Selected over {ru_label} on shortest travel time after equal weather risk."
                )

        if float(best_rs.get("severe_risk_miles", 0.0)) > 0:
            safety_warnings.append(
                f"{best_label} includes {best_rs.get('severe_risk_miles', 0):.2f} SEVERE miles. "
                "Exercise heightened caution and monitor live advisories."
            )

        ranking_explanation = (
            f"{best_label} is recommended based on Spotter AI safety priority: "
            "(1) Fewest Severe miles, (2) Fewest High miles, (3) Lowest average risk, "
            "(4) Shortest travel time, with NO_TRAVEL and incomplete-coverage routes excluded."
        )

    comparison = []
    for idx, r in enumerate(ranked, start=1):
        rs = r.get("risk_summary") or {}
        nt_miles = float(rs.get("no_travel_miles", 0.0))
        is_rec = recommended_id is not None and r.get("route_id") == recommended_id
        comparison.append(
            {
                "rank": idx,
                "route_id": r.get("route_id"),
                "label": r.get("label"),
                "is_recommended": is_rec,
                "has_no_travel": nt_miles > 0.0,
                "distance_miles": r.get("distance_miles"),
                "duration_minutes": r.get("duration_minutes"),
                "estimated_arrival_time": r.get("estimated_arrival_time"),
                "risk_summary": rs,
            }
        )

    return {
        "recommended_route_id": recommended_id,
        "safe_route_available": safe_available,
        "confidence": confidence,
        "ranking_explanation": ranking_explanation,
        "reasons": reasons,
        "safety_warnings": safety_warnings,
        "no_travel_routes": [r.get("route_id") for r in blocked],
        "route_comparison": comparison,
    }
