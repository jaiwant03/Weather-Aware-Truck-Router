from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from routes.checkpoints import generate_route_checkpoints
from routes.service import _routes_are_similar, fetch_driving_routes


def _sample_corridor():
    return [
        [-90.0, 40.0],
        [-89.0, 40.0],
        [-88.0, 40.0],
        [-87.4, 40.0],
    ]


def test_checkpoint_intervals_10_25_50_and_partial_segment():
    coords = _sample_corridor()
    dep = datetime(2026, 12, 14, 12, 0, tzinfo=timezone(timedelta(hours=5, minutes=30)))

    cps_10 = generate_route_checkpoints(coords, 105.0, 6000.0, dep, interval_miles=10)
    cps_25 = generate_route_checkpoints(coords, 105.0, 6000.0, dep, interval_miles=25)
    cps_50 = generate_route_checkpoints(coords, 105.0, 6000.0, dep, interval_miles=50)

    assert sum(1 for c in cps_10 if c["checkpoint_type"] == "INTERVAL") == 10
    assert sum(1 for c in cps_25 if c["checkpoint_type"] == "INTERVAL") == 4
    assert sum(1 for c in cps_50 if c["checkpoint_type"] == "INTERVAL") == 2
    assert cps_25[-1]["checkpoint_type"] == "DESTINATION"
    # Final partial segment from 100 mi to 105 mi is 5.0 miles
    assert cps_25[-1]["distance_from_previous_miles"] == 5.0
    # Timezone normalized to UTC
    assert cps_25[0]["estimated_arrival_time"].endswith("+00:00")


def test_coordinate_interpolation_and_non_uniform_duration():
    coords = [
        [-90.0, 40.0],
        [-89.0, 40.0],
        [-88.0, 40.0],
    ]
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
    assert mid["eta_method"] == "mapbox_segment_duration"
    assert mid["elapsed_minutes"] < 25.0


def test_route_deduplication_and_three_route_waypoint_discovery(settings):
    settings.MAPBOX_ACCESS_TOKEN = "pk.test"
    orig = [76.9558, 11.0168]
    dest = [80.2707, 13.0827]

    route_a = {
        "distance": 500000,
        "duration": 30000,
        "geometry": {"type": "LineString", "coordinates": [orig, [78.5, 12.0], dest]},
        "legs": [],
    }
    route_dup = {
        "distance": 501000,
        "duration": 30100,
        "geometry": {"type": "LineString", "coordinates": [orig, [78.51, 12.01], dest]},
        "legs": [],
    }
    route_b = {
        "distance": 540000,
        "duration": 33000,
        "geometry": {"type": "LineString", "coordinates": [orig, [77.8, 13.2], dest]},
        "legs": [],
    }
    route_c = {
        "distance": 560000,
        "duration": 35000,
        "geometry": {"type": "LineString", "coordinates": [orig, [79.1, 10.9], dest]},
        "legs": [],
    }

    assert _routes_are_similar(route_a["geometry"]["coordinates"], route_dup["geometry"]["coordinates"])
    assert not _routes_are_similar(route_a["geometry"]["coordinates"], route_b["geometry"]["coordinates"])

    with patch("routes.service._call_mapbox_directions") as mock_call, patch(
        "routes.service.cache.get", return_value=None
    ), patch("routes.service.cache.set"):
        # Primary returns 1 + 1 duplicate; waypoint calls return route_b and route_c
        mock_call.side_effect = [
            [route_a, route_dup],
            [route_b],
            [route_c],
        ]
        res = fetch_driving_routes(orig, dest, datetime(2026, 12, 14, 12, 0, tzinfo=timezone.utc))
        assert res["alternatives_count"] == 3
        assert len(res["routes"]) == 3
        assert res["limitation_note"] is None
