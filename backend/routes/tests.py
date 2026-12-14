from datetime import datetime, timezone
from routes.checkpoints import generate_route_checkpoints


def _sample_corridor():
    # Roughly ~138 miles east-west along ~40N
    coords = [
        [-90.0, 40.0],
        [-89.0, 40.0],
        [-88.0, 40.0],
        [-87.4, 40.0],
    ]
    return coords


def test_checkpoint_intervals_10_25_50():
    coords = _sample_corridor()
    dep = datetime(2026, 12, 14, 12, 0, tzinfo=timezone.utc)

    cps_10 = generate_route_checkpoints(coords, 100.0, 6000.0, dep, interval_miles=10)
    cps_25 = generate_route_checkpoints(coords, 100.0, 6000.0, dep, interval_miles=25)
    cps_50 = generate_route_checkpoints(coords, 100.0, 6000.0, dep, interval_miles=50)

    # Interval checkpoints exclude ORIGIN and DESTINATION
    assert sum(1 for c in cps_10 if c["checkpoint_type"] == "INTERVAL") == 9
    assert sum(1 for c in cps_25 if c["checkpoint_type"] == "INTERVAL") == 3
    assert sum(1 for c in cps_50 if c["checkpoint_type"] == "INTERVAL") == 1
    assert cps_25[0]["checkpoint_type"] == "ORIGIN"
    assert cps_25[-1]["checkpoint_type"] == "DESTINATION"


def test_coordinate_interpolation_and_non_uniform_duration():
    coords = [
        [-90.0, 40.0],
        [-89.0, 40.0],
        [-88.0, 40.0],
    ]
    # Segment 1 takes 1000s (fast highway), Segment 2 takes 5000s (slow traffic)
    legs = [{"annotation": {"duration": [1000.0, 5000.0]}}]
    dep = datetime(2026, 12, 14, 12, 0, tzinfo=timezone.utc)

    cps = generate_route_checkpoints(
        coords,
        total_distance_miles=100.0,
        total_duration_seconds=6000.0,
        departure_time=dep,
        interval_miles=50,
        legs=legs,
    )
    mid = cps[1]
    assert mid["distance_from_origin_miles"] == 50.0
    assert abs(mid["longitude"] - (-89.0)) < 0.05
    # Arrival at midpoint should reflect 1000s (~16.7 min), NOT uniform 3000s (50 min)
    assert mid["elapsed_minutes"] < 25.0
