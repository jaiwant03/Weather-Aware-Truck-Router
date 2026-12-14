from unittest.mock import MagicMock, patch

from django.core.cache import cache

from weather.service import fetch_hourly_forecasts_batch


def _sample_hourly_payload():
    return {
        "hourly": {
            "time": ["2026-12-15T12:00", "2026-12-15T13:00"],
            "wind_speed_10m": [15.0, 20.0],
            "wind_direction_10m": [180.0, 190.0],
            "rain": [2.54, 0.0],
            "snowfall": [0.0, 2.54],
            "temperature_2m": [72.0, 70.0],
            "weather_code": [3, 61],
        }
    }


def test_batch_fetch_multiple_coordinates_single_request():
    cache.clear()
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = [_sample_hourly_payload(), _sample_hourly_payload()]

    mock_session = MagicMock()
    mock_session.get.return_value = mock_resp

    with patch("weather.service._build_session", return_value=mock_session):
        forecasts, errors = fetch_hourly_forecasts_batch(
            [(11.0168, 76.9558), (10.0104, 77.4768), (11.0169, 76.9559)],
            forecast_hours=48,
        )

    assert not errors
    # First and third coords round to the same (11.02, 76.96) grid cell -> 2 unique cells
    assert len(forecasts) == 2
    assert mock_session.get.call_count == 1
    call_params = mock_session.get.call_args.kwargs["params"]
    assert call_params["latitude"] == "11.02,10.01"
    assert call_params["longitude"] == "76.96,77.48"

    first = forecasts[(11.02, 76.96)]["hourly"][0]
    assert first["wind_mph"] == 15.0
    assert first["rain_in_per_hr"] == 0.1
    assert first["snow_in_per_hr"] == 0.0

    # Subsequent call for the same cells must hit Django cache without HTTP calls
    forecasts_cached, errors_cached = fetch_hourly_forecasts_batch(
        [(11.02, 76.96), (10.01, 77.48)],
        forecast_hours=48,
    )
    assert not errors_cached
    assert len(forecasts_cached) == 2
    assert mock_session.get.call_count == 1


def test_batch_fetch_single_coordinate_dict_response():
    cache.clear()
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = _sample_hourly_payload()

    mock_session = MagicMock()
    mock_session.get.return_value = mock_resp

    with patch("weather.service._build_session", return_value=mock_session):
        forecasts, errors = fetch_hourly_forecasts_batch([(11.02, 76.96)], forecast_hours=48)

    assert not errors
    assert (11.02, 76.96) in forecasts
    assert forecasts[(11.02, 76.96)]["hourly"][1]["snow_in_per_hr"] == 1.0


def test_batch_fetch_handles_http_error_honestly():
    cache.clear()
    mock_resp = MagicMock()
    mock_resp.status_code = 429

    mock_session = MagicMock()
    mock_session.get.return_value = mock_resp

    with patch("weather.service._build_session", return_value=mock_session):
        forecasts, errors = fetch_hourly_forecasts_batch([(11.02, 76.96)], forecast_hours=48)

    assert not forecasts
    assert (11.02, 76.96) in errors
    assert "429" in errors[(11.02, 76.96)]


def test_batch_fetch_falls_back_to_met_norway_on_openmeteo_429():
    cache.clear()
    openmeteo_429 = MagicMock()
    openmeteo_429.status_code = 429

    met_ok = MagicMock()
    met_ok.status_code = 200
    met_ok.json.return_value = {
        "properties": {
            "timeseries": [
                {
                    "time": "2026-12-15T12:00:00Z",
                    "data": {
                        "instant": {
                            "details": {
                                "air_temperature": 25.0,
                                "wind_from_direction": 180.0,
                                "wind_speed": 10.0,
                            }
                        },
                        "next_1_hours": {
                            "summary": {"symbol_code": "rain"},
                            "details": {"precipitation_amount": 2.54},
                        },
                    },
                }
            ]
        }
    }

    mock_session = MagicMock()
    mock_session.get.side_effect = [openmeteo_429, met_ok]

    with patch("weather.service._build_session", return_value=mock_session):
        forecasts, errors = fetch_hourly_forecasts_batch([(11.02, 76.96)], forecast_hours=48)

    assert not errors
    assert (11.02, 76.96) in forecasts
    rec = forecasts[(11.02, 76.96)]["hourly"][0]
    assert rec["wind_mph"] == 22.37
    assert rec["rain_in_per_hr"] == 0.1
    assert rec["snow_in_per_hr"] == 0.0
    assert rec["temperature_f"] == 77.0
