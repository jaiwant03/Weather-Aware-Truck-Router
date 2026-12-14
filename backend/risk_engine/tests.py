from risk_engine.engine import (
    RISK_HIGH,
    RISK_LOW,
    RISK_MODERATE,
    RISK_NO_TRAVEL,
    RISK_SEVERE,
    RISK_UNKNOWN,
    aggregate_route_risk,
    classify_rain_risk,
    classify_snow_risk,
    classify_wind_risk,
    evaluate_checkpoint_risk,
)


def test_wind_thresholds_and_load_rules():
    assert classify_wind_risk(24.99, 25000) == RISK_LOW
    assert classify_wind_risk(25.0, 25000) == RISK_MODERATE
    assert classify_wind_risk(34.99, 25000) == RISK_MODERATE
    assert classify_wind_risk(35.0, 40000) == RISK_HIGH
    assert classify_wind_risk(35.0, 40001) == RISK_SEVERE  # >40,000 lb override
    assert classify_wind_risk(44.99, 45000) == RISK_SEVERE
    assert classify_wind_risk(45.0, 30000) == RISK_SEVERE
    assert classify_wind_risk(45.0, 30001) == RISK_NO_TRAVEL  # >30,000 lb override
    assert classify_wind_risk(54.99, 35000) == RISK_NO_TRAVEL
    assert classify_wind_risk(55.0, 10000) == RISK_NO_TRAVEL  # >=55 mph for every load
    assert classify_wind_risk(None, 35000) == RISK_UNKNOWN


def test_rain_thresholds():
    assert classify_rain_risk(0.09) == RISK_LOW
    assert classify_rain_risk(0.10) == RISK_MODERATE
    assert classify_rain_risk(0.24) == RISK_MODERATE
    assert classify_rain_risk(0.25) == RISK_HIGH
    assert classify_rain_risk(0.49) == RISK_HIGH
    assert classify_rain_risk(0.50) == RISK_SEVERE
    assert classify_rain_risk(1.00) == RISK_SEVERE  # 0.50 to 1.00 inclusive
    assert classify_rain_risk(1.01) == RISK_NO_TRAVEL
    assert classify_rain_risk(None) == RISK_UNKNOWN


def test_snow_thresholds():
    assert classify_snow_risk(0.49) == RISK_LOW
    assert classify_snow_risk(0.50) == RISK_MODERATE
    assert classify_snow_risk(0.99) == RISK_MODERATE
    assert classify_snow_risk(1.00) == RISK_HIGH
    assert classify_snow_risk(1.99) == RISK_HIGH
    assert classify_snow_risk(2.00) == RISK_SEVERE
    assert classify_snow_risk(3.00) == RISK_SEVERE  # 2.0 to 3.0 inclusive
    assert classify_snow_risk(3.01) == RISK_NO_TRAVEL
    assert classify_snow_risk(None) == RISK_UNKNOWN


def test_missing_weather_never_classified_as_low():
    res_all_missing = evaluate_checkpoint_risk(None, None, None, 35000)
    assert res_all_missing["overall_risk"] == RISK_UNKNOWN
    assert res_all_missing["has_missing_data"] is True

    # Wind is LOW, but rain/snow missing -> must NOT be classified as LOW
    res_partial_low = evaluate_checkpoint_risk(10.0, None, None, 35000)
    assert res_partial_low["overall_risk"] == RISK_UNKNOWN

    # Wind is NO_TRAVEL while snow is missing -> NO_TRAVEL must never be downgraded
    res_partial_nt = evaluate_checkpoint_risk(60.0, 0.0, None, 35000)
    assert res_partial_nt["overall_risk"] == RISK_NO_TRAVEL


def test_combined_weather_highest_wins():
    res = evaluate_checkpoint_risk(wind_mph=28.0, rain_in_per_hr=0.60, snow_in_per_hr=0.1, load_weight_lb=25000)
    assert res["wind_risk"] == RISK_MODERATE
    assert res["rain_risk"] == RISK_SEVERE
    assert res["snow_risk"] == RISK_LOW
    assert res["overall_risk"] == RISK_SEVERE


def test_distance_weighted_aggregation_no_double_counting():
    cps = [
        {"distance_from_origin_miles": 0.0, "weather": {"wind_mph": 10, "rain_in_per_hr": 0, "snow_in_per_hr": 0}},
        {"distance_from_origin_miles": 50.0, "weather": {"wind_mph": 40, "rain_in_per_hr": 0, "snow_in_per_hr": 0}},
        {"distance_from_origin_miles": 100.0, "weather": {"wind_mph": None, "rain_in_per_hr": None, "snow_in_per_hr": None}},
    ]
    summary = aggregate_route_risk(100.0, cps, load_weight_lb=30000)
    total_bucketed = (
        summary["low_risk_miles"]
        + summary["moderate_risk_miles"]
        + summary["high_risk_miles"]
        + summary["severe_risk_miles"]
        + summary["no_travel_miles"]
        + summary["unassessed_miles"]
    )
    assert round(total_bucketed, 2) == 100.0
    assert summary["low_risk_miles"] == 25.0
    assert summary["high_risk_miles"] == 50.0
    assert summary["unassessed_miles"] == 25.0
