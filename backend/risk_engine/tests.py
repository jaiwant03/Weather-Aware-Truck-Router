import pytest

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


@pytest.mark.parametrize(
    "wind,rain,snow,load,expected",
    [
        (20, 0.05, 0, 20000, RISK_LOW),
        (30, 0.05, 0, 20000, RISK_MODERATE),
        (40, 0.05, 0, 30000, RISK_HIGH),
        (40, 0.05, 0, 45000, RISK_SEVERE),
        (40, 0.05, 0, 40000, RISK_HIGH),  # Exact 40,000 lb must NOT trigger Rule 3
        (50, 0.05, 0, 30000, RISK_SEVERE),  # Exact 30,000 lb must NOT trigger Rule 2
        (50, 0.05, 0, 35000, RISK_NO_TRAVEL),
        (55, 0.05, 0, 10000, RISK_NO_TRAVEL),
        (15, 0.30, 0, 20000, RISK_HIGH),
        (15, 0.75, 0, 20000, RISK_SEVERE),
        (15, 1.20, 0, 20000, RISK_NO_TRAVEL),
        (15, 0, 1.50, 20000, RISK_HIGH),
        (15, 0, 2.50, 20000, RISK_SEVERE),
        (15, 0, 3.50, 20000, RISK_NO_TRAVEL),
    ],
)
def test_assessment_table_scenarios(wind, rain, snow, load, expected):
    res = evaluate_checkpoint_risk(wind, rain, snow, load)
    assert res["overall_risk"] == expected


def test_decimal_wind_and_exact_boundaries():
    assert classify_wind_risk(24.99, 25000) == RISK_LOW
    assert classify_wind_risk(25.0, 25000) == RISK_MODERATE
    assert classify_wind_risk(34.9, 45000) == RISK_MODERATE
    assert classify_wind_risk(35.0, 40000) == RISK_HIGH
    assert classify_wind_risk(35.1, 40001) == RISK_SEVERE
    assert classify_wind_risk(44.9, 45000) == RISK_SEVERE
    assert classify_wind_risk(45.0, 30000) == RISK_SEVERE
    assert classify_wind_risk(45.1, 30001) == RISK_NO_TRAVEL
    assert classify_wind_risk(54.99, 10000) == RISK_SEVERE
    assert classify_wind_risk(55.0, 10000) == RISK_NO_TRAVEL


def test_rain_and_snow_exact_boundaries():
    assert classify_rain_risk(0.099) == RISK_LOW
    assert classify_rain_risk(0.10) == RISK_MODERATE
    assert classify_rain_risk(0.249) == RISK_MODERATE
    assert classify_rain_risk(0.25) == RISK_HIGH
    assert classify_rain_risk(0.499) == RISK_HIGH
    assert classify_rain_risk(0.50) == RISK_SEVERE
    assert classify_rain_risk(1.00) == RISK_SEVERE
    assert classify_rain_risk(1.001) == RISK_NO_TRAVEL

    assert classify_snow_risk(0.499) == RISK_LOW
    assert classify_snow_risk(0.50) == RISK_MODERATE
    assert classify_snow_risk(0.999) == RISK_MODERATE
    assert classify_snow_risk(1.00) == RISK_HIGH
    assert classify_snow_risk(1.999) == RISK_HIGH
    assert classify_snow_risk(2.00) == RISK_SEVERE
    assert classify_snow_risk(3.00) == RISK_SEVERE
    assert classify_snow_risk(3.001) == RISK_NO_TRAVEL


def test_missing_weather_never_classified_as_low():
    res_all_missing = evaluate_checkpoint_risk(None, None, None, 35000)
    assert res_all_missing["overall_risk"] == RISK_UNKNOWN
    assert res_all_missing["has_missing_data"] is True

    res_partial_low = evaluate_checkpoint_risk(10.0, None, None, 35000)
    assert res_partial_low["overall_risk"] == RISK_UNKNOWN

    res_partial_nt = evaluate_checkpoint_risk(60.0, 0.0, None, 35000)
    assert res_partial_nt["overall_risk"] == RISK_NO_TRAVEL


def test_consecutive_segment_aggregation_and_partial_final_segment():
    # Total route distance 62.5 miles with 25-mile interval -> checkpoints at 0, 25, 50, 62.5
    cps = [
        {"distance_from_origin_miles": 0.0, "weather": {"wind_mph": 10, "rain_in_per_hr": 0, "snow_in_per_hr": 0}},
        {"distance_from_origin_miles": 25.0, "weather": {"wind_mph": 30, "rain_in_per_hr": 0, "snow_in_per_hr": 0}},
        {"distance_from_origin_miles": 50.0, "weather": {"wind_mph": 10, "rain_in_per_hr": 0, "snow_in_per_hr": 0}},
        {"distance_from_origin_miles": 62.5, "weather": {"wind_mph": 10, "rain_in_per_hr": 0, "snow_in_per_hr": 0}},
    ]
    summary = aggregate_route_risk(62.5, cps, load_weight_lb=30000)
    # Seg 0-25: max(LOW, MODERATE) = MODERATE (25 mi)
    # Seg 25-50: max(MODERATE, LOW) = MODERATE (25 mi)
    # Seg 50-62.5: max(LOW, LOW) = LOW (12.5 mi partial segment)
    assert summary["moderate_risk_miles"] == 50.0
    assert summary["low_risk_miles"] == 12.5
    assert summary["average_risk_complete"] is True
    expected_avg = (50.0 * 2 + 12.5 * 1) / 62.5
    assert abs(summary["average_risk"] - expected_avg) < 1e-4


def test_incomplete_coverage_marks_unknown_miles():
    cps = [
        {"distance_from_origin_miles": 0.0, "weather": {"wind_mph": 10, "rain_in_per_hr": 0, "snow_in_per_hr": 0}},
        {"distance_from_origin_miles": 50.0, "weather": {"wind_mph": None, "rain_in_per_hr": None, "snow_in_per_hr": None}},
    ]
    summary = aggregate_route_risk(50.0, cps, load_weight_lb=30000)
    assert summary["unassessed_miles"] == 50.0
    assert summary["average_risk_complete"] is False
    assert summary["forecast_coverage_ratio"] == 0.0
