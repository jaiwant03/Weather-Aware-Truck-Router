from recommendations.engine import recommend_routes


def _make_route(rid, severe=0.0, high=0.0, avg=1.0, dur=3600.0, no_travel=0.0, coverage=1.0):
    return {
        "route_id": rid,
        "label": rid.upper(),
        "distance_miles": 100.0,
        "duration_seconds": dur,
        "duration_minutes": dur / 60.0,
        "estimated_arrival_time": "2026-12-14T15:00:00Z",
        "risk_summary": {
            "no_travel_miles": no_travel,
            "severe_risk_miles": severe,
            "high_risk_miles": high,
            "average_risk": avg,
            "average_risk_raw": avg,
            "forecast_coverage_ratio": coverage,
            "unassessed_miles": 0.0 if coverage == 1.0 else 20.0,
        },
    }


def test_lexicographical_priority_severe_then_high_then_avg_then_time():
    r1 = _make_route("r1", severe=10.0, high=0.0, avg=1.2, dur=1000)
    r2 = _make_route("r2", severe=0.0, high=20.0, avg=1.8, dur=5000)
    res = recommend_routes([r1, r2])
    assert res["recommended_route_id"] == "r2"

    r3 = _make_route("r3", severe=0.0, high=5.0, avg=2.5, dur=8000)
    res2 = recommend_routes([r2, r3])
    assert res2["recommended_route_id"] == "r3"

    r4 = _make_route("r4", severe=0.0, high=5.0, avg=1.5, dur=9000)
    res3 = recommend_routes([r3, r4])
    assert res3["recommended_route_id"] == "r4"

    r5 = _make_route("r5", severe=0.0, high=5.0, avg=1.5, dur=4000)
    res4 = recommend_routes([r4, r5])
    assert res4["recommended_route_id"] == "r5"


def test_no_travel_hard_constraint_and_message():
    r_nt = _make_route("r_nt", no_travel=5.0, severe=0.0, high=0.0, avg=1.1, dur=1000)
    r_safe = _make_route("r_safe", no_travel=0.0, severe=15.0, high=10.0, avg=2.2, dur=5000)
    res = recommend_routes([r_nt, r_safe])
    assert res["recommended_route_id"] == "r_safe"
    assert res["safe_route_available"] is True
    assert "r_nt" in res["no_travel_routes"]

    res_none = recommend_routes([r_nt])
    assert res_none["recommended_route_id"] is None
    assert res_none["safe_route_available"] is False
    assert "No safe route available for the selected departure time and load weight." in res_none["ranking_explanation"]


def test_incomplete_coverage_excluded_from_safe_recommendations():
    r_partial = _make_route("r_partial", coverage=0.6)
    res = recommend_routes([r_partial])
    assert res["recommended_route_id"] is None
    assert res["safe_route_available"] is False
    assert res["confidence"] == "LOW"
