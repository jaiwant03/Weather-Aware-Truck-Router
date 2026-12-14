"""
Route Recommendation Engine.

Implements strict lexicographical safety priority:
1. Hard safety constraint: Exclude routes with NO_TRAVEL exposure when feasible alternatives exist.
   If ALL routes have NO_TRAVEL exposure, report that no route is currently safe to recommend.
2. Fewest Severe miles.
3. Fewest High miles.
4. Lowest average risk.
5. Shortest travel time.
"""

from typing import Any


def _route_sort_key(route: dict[str, Any]) -> tuple:
    summary = route.get("risk_summary") or {}
    no_travel_miles = float(summary.get("no_travel_miles", 0.0))
    severe_miles = float(summary.get("severe_risk_miles", 0.0))
    high_miles = float(summary.get("high_risk_miles", 0.0))
    avg_risk = summary.get("average_risk")
    avg_risk_val = float(avg_risk) if avg_risk is not None else float("inf")
    duration_sec = float(route.get("duration_seconds", 0.0))

    return (
        1 if no_travel_miles > 0 else 0,
        severe_miles,
        high_miles,
        avg_risk_val,
        duration_sec,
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
    feasible = [r for r in ranked if float((r.get("risk_summary") or {}).get("no_travel_miles", 0.0)) == 0.0]
    blocked = [r for r in ranked if float((r.get("risk_summary") or {}).get("no_travel_miles", 0.0)) > 0.0]

    safety_warnings: list[str] = []
    reasons: list[str] = []

    for r in blocked:
        rs = r.get("risk_summary") or {}
        nt_miles = rs.get("no_travel_miles", 0.0)
        label = r.get("label") or r.get("route_id")
        safety_warnings.append(
            f"{label} has {nt_miles:.2f} NO_TRAVEL miles and violates hard safety thresholds."
        )

    # Check forecast coverage across all routes
    incomplete_routes = [
        r for r in ranked
        if float((r.get("risk_summary") or {}).get("forecast_coverage_ratio", 0.0)) < 1.0
        or float((r.get("risk_summary") or {}).get("unassessed_miles", 0.0)) > 0.0
    ]

    if not feasible:
        confidence = "LOW"
        safety_warnings.insert(
            0,
            "CRITICAL SAFETY ALERT: Every available route contains NO_TRAVEL weather exposure. "
            "No route is currently safe to recommend. Delay departure or await improved conditions.",
        )
        ranking_explanation = (
            "All available route alternatives contain NO_TRAVEL segments (extreme wind, rain, snow, "
            "or load-restricted wind). In accordance with Spotter AI safety policy, no route is recommended."
        )
        recommended_id = None
        safe_available = False
    else:
        best = feasible[0]
        recommended_id = best.get("route_id")
        safe_available = True
        best_rs = best.get("risk_summary") or {}
        best_label = best.get("label") or recommended_id

        coverage = float(best_rs.get("forecast_coverage_ratio", 0.0))
        if coverage >= 0.99:
            confidence = "HIGH"
        elif coverage >= 0.70:
            confidence = "MEDIUM"
        else:
            confidence = "LOW"

        reasons.append(
            f"Zero NO_TRAVEL exposure along the {best.get('distance_miles', 0):.1f}-mile corridor."
        )
        reasons.append(
            f"Lowest severe-weather exposure ({best_rs.get('severe_risk_miles', 0):.2f} severe miles, "
            f"{best_rs.get('high_risk_miles', 0):.2f} high-risk miles)."
        )
        avg_risk = best_rs.get("average_risk")
        if avg_risk is not None:
            reasons.append(f"Distance-weighted average risk score: {avg_risk:.2f} / 5.00.")

        if len(feasible) > 1:
            runner_up = feasible[1]
            ru_rs = runner_up.get("risk_summary") or {}
            ru_label = runner_up.get("label") or runner_up.get("route_id")
            if float(best_rs.get("severe_risk_miles", 0.0)) < float(ru_rs.get("severe_risk_miles", 0.0)):
                reasons.append(
                    f"Selected over {ru_label} due to fewer severe-risk miles "
                    f"({best_rs.get('severe_risk_miles', 0):.2f} vs {ru_rs.get('severe_risk_miles', 0):.2f})."
                )
            elif float(best_rs.get("high_risk_miles", 0.0)) < float(ru_rs.get("high_risk_miles", 0.0)):
                reasons.append(
                    f"Selected over {ru_label} due to fewer high-risk miles "
                    f"({best_rs.get('high_risk_miles', 0):.2f} vs {ru_rs.get('high_risk_miles', 0):.2f})."
                )
            elif (best_rs.get("average_risk") or float("inf")) < (ru_rs.get("average_risk") or float("inf")):
                reasons.append(
                    f"Selected over {ru_label} due to lower average risk "
                    f"({best_rs.get('average_risk')} vs {ru_rs.get('average_risk')})."
                )
            else:
                reasons.append(
                    f"Selected over {ru_label} on travel-time tie-breaker after equal weather risk."
                )

        if float(best_rs.get("severe_risk_miles", 0.0)) > 0:
            safety_warnings.append(
                f"{best_label} still includes {best_rs.get('severe_risk_miles', 0):.2f} SEVERE miles. "
                "Exercise heightened caution and monitor live advisories."
            )

        ranking_explanation = (
            f"{best_label} is recommended based on Spotter AI safety priority "
            "(1. No NO_TRAVEL exposure, 2. Fewest Severe miles, 3. Fewest High miles, "
            "4. Lowest average risk, 5. Shortest travel time)."
        )

    if incomplete_routes:
        safety_warnings.append(
            f"Incomplete forecast coverage on {len(incomplete_routes)} route(s); "
            "unassessed miles are tracked separately and reduce recommendation confidence."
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
