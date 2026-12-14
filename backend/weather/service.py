"""
Open-Meteo Weather Service with coordinate caching and honest unit/horizon handling.

Unit Conversion & Assumptions:
- Wind speed: Requested directly in mph via `wind_speed_unit=mph`.
- Rain: Open-Meteo hourly `rain` is 1-hour liquid rain accumulation in millimeters (mm).
  Converted to mean hourly rainfall intensity in inches/hour via `mm / 25.4`.
- Snowfall: Open-Meteo hourly `snowfall` is 1-hour snowfall depth in centimeters (cm).
  Converted to mean hourly snowfall intensity in inches/hour via `cm / 2.54`.
- Forecast Horizon: Uses only timestamps actually returned by Open-Meteo (up to 48h window).
  Never extrapolates beyond the returned horizon.
"""

import logging
import socket
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any, Optional

import requests
import urllib3.util.connection as urllib3_cn
from django.core.cache import cache
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from common.exceptions import ExternalAPIError

# Render/Docker containers often have broken IPv6 routes to api.open-meteo.com;
# forcing IPv4 avoids 30-120s TCP SYN stalls.
urllib3_cn.allowed_gai_family = lambda: socket.AF_INET

logger = logging.getLogger("spotter.weather")

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
MET_NORWAY_URL = "https://api.met.no/weatherapi/locationforecast/2.0/compact"
MM_PER_INCH = 25.4
CM_PER_INCH = 2.54
MS_TO_MPH = 2.236936
MATCH_TOLERANCE_SECONDS = 5400  # 90 minutes max distance to nearest hourly bucket
CACHE_TTL_SECONDS = 900  # 15 minutes
BATCH_CHUNK_SIZE = 25


def _build_session() -> requests.Session:
    session = requests.Session()
    session.headers.update(
        {
            "User-Agent": "HaulWise-WeatherRouter/1.0 (https://github.com/jaiwant03/Weather-Aware-Truck-Router)"
        }
    )
    retry = Retry(
        total=1,
        backoff_factor=0.2,
        status_forcelist=(500, 502, 503, 504),
        allowed_methods=("GET",),
        respect_retry_after_header=False,
    )
    session.mount("https://", HTTPAdapter(max_retries=retry))
    return session


def _parse_iso_utc(ts: str) -> datetime:
    cleaned = ts.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _parse_openmeteo_location_payload(
    data: dict[str, Any], grid_lat: float, grid_lon: float
) -> dict[str, Any]:
    hourly = data.get("hourly") or {}
    times = hourly.get("time") or []
    winds = hourly.get("wind_speed_10m") or []
    wind_dirs = hourly.get("wind_direction_10m") or []
    rains = hourly.get("rain") or []
    snows = hourly.get("snowfall") or []
    temps = hourly.get("temperature_2m") or []
    codes = hourly.get("weather_code") or []

    records = []
    for idx, t_str in enumerate(times):
        wind_val = winds[idx] if idx < len(winds) else None
        wind_dir = wind_dirs[idx] if idx < len(wind_dirs) else None
        rain_mm = rains[idx] if idx < len(rains) else None
        snow_cm = snows[idx] if idx < len(snows) else None
        temp_f = temps[idx] if idx < len(temps) else None
        w_code = codes[idx] if idx < len(codes) else None

        records.append(
            {
                "time": f"{t_str}:00Z" if len(t_str) == 16 else t_str,
                "wind_mph": round(float(wind_val), 2) if wind_val is not None else None,
                "wind_direction_deg": round(float(wind_dir), 1) if wind_dir is not None else None,
                "rain_in_per_hr": round(float(rain_mm) / MM_PER_INCH, 4) if rain_mm is not None else None,
                "snow_in_per_hr": round(float(snow_cm) / CM_PER_INCH, 4) if snow_cm is not None else None,
                "temperature_f": round(float(temp_f), 1) if temp_f is not None else None,
                "weather_code": int(w_code) if w_code is not None else None,
            }
        )

    return {
        "latitude": grid_lat,
        "longitude": grid_lon,
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "unit_assumptions": {
            "wind_mph": "Open-Meteo wind_speed_10m requested in mph",
            "rain_in_per_hr": "Hourly rain accumulation (mm) / 25.4 over 1-hour bucket",
            "snow_in_per_hr": "Hourly snowfall depth (cm) / 2.54 over 1-hour bucket",
        },
        "hourly": records,
    }


def fetch_hourly_forecast(lat: float, lon: float, forecast_hours: int = 48) -> dict[str, Any]:
    """
    Fetch hourly weather forecast from Open-Meteo for (lat, lon).
    Uses Django cache keyed by 0.01-degree grid cell to avoid duplicate calls.
    """
    grid_lat = round(float(lat), 2)
    grid_lon = round(float(lon), 2)
    cache_key = f"openmeteo:v2:{grid_lat}:{grid_lon}:{forecast_hours}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    params = {
        "latitude": grid_lat,
        "longitude": grid_lon,
        "hourly": "wind_speed_10m,wind_direction_10m,rain,snowfall,temperature_2m,weather_code",
        "wind_speed_unit": "mph",
        "precipitation_unit": "mm",
        "temperature_unit": "fahrenheit",
        "timezone": "UTC",
        "forecast_hours": max(1, min(int(forecast_hours), 72)),
    }

    session = _build_session()
    try:
        resp = session.get(OPEN_METEO_URL, params=params, timeout=(4, 8))
    except requests.RequestException as exc:
        logger.error("Open-Meteo request failed: %s", exc.__class__.__name__)
        raise ExternalAPIError(
            service="Open-Meteo",
            message="Failed to reach Open-Meteo weather forecast service.",
        ) from exc

    if resp.status_code != 200:
        raise ExternalAPIError(
            service="Open-Meteo",
            message=f"Open-Meteo returned HTTP {resp.status_code}.",
        )

    data = resp.json()
    result = _parse_openmeteo_location_payload(data, grid_lat, grid_lon)
    cache.set(cache_key, result, CACHE_TTL_SECONDS)
    return result


def _met_symbol_to_wmo(symbol_code: str) -> int:
    s = (symbol_code or "").lower()
    if "thunder" in s:
        return 95
    if "snow" in s:
        return 73
    if "sleet" in s:
        return 68
    if "heavyrain" in s:
        return 65
    if "rain" in s:
        return 61
    if "fog" in s:
        return 45
    if "cloudy" in s and "partly" not in s:
        return 3
    if "partlycloudy" in s:
        return 2
    if "fair" in s:
        return 1
    return 0


def _fetch_met_norway_forecast(
    session: requests.Session,
    grid_lat: float,
    grid_lon: float,
    forecast_hours: int = 48,
) -> dict[str, Any]:
    """
    Fallback real-time hourly forecast from MET Norway Locationforecast 2.0
    when Open-Meteo is rate-limited (HTTP 429) or unreachable.
    """
    try:
        resp = session.get(
            MET_NORWAY_URL,
            params={"lat": grid_lat, "lon": grid_lon},
            timeout=(4, 8),
        )
    except requests.RequestException as exc:
        raise ExternalAPIError(
            service="MET Norway",
            message="Failed to reach MET Norway weather forecast service.",
        ) from exc

    if resp.status_code != 200:
        raise ExternalAPIError(
            service="MET Norway",
            message=f"MET Norway returned HTTP {resp.status_code}.",
        )

    payload = resp.json()
    timeseries = (payload.get("properties") or {}).get("timeseries") or []
    clamped_hours = max(1, min(int(forecast_hours), 72))
    records = []

    for entry in timeseries:
        if len(records) >= clamped_hours:
            break
        t_str = entry.get("time")
        data = entry.get("data") or {}
        instant = (data.get("instant") or {}).get("details") or {}
        next_1h = data.get("next_1_hours") or {}
        next_1h_details = next_1h.get("details") or {}

        # Only include records with 1-hour precipitation bucket so intensity is never guessed from 6h sums
        if "precipitation_amount" not in next_1h_details:
            continue

        wind_ms = instant.get("wind_speed")
        wind_dir = instant.get("wind_from_direction")
        temp_c = instant.get("air_temperature")
        precip_mm = next_1h_details.get("precipitation_amount")
        symbol_code = ((next_1h.get("summary") or {}).get("symbol_code")) or ""
        sym_lower = symbol_code.lower()

        rain_in: Optional[float] = None
        snow_in: Optional[float] = None
        if precip_mm is not None:
            p_mm = float(precip_mm)
            if "snow" in sym_lower and "sleet" not in sym_lower:
                rain_in = 0.0
                snow_in = round(p_mm / CM_PER_INCH, 4)  # 10:1 snow-to-liquid depth ratio (1mm SWE -> 1cm snow)
            elif "sleet" in sym_lower:
                rain_in = round((p_mm * 0.5) / MM_PER_INCH, 4)
                snow_in = round((p_mm * 0.5) / CM_PER_INCH, 4)
            else:
                rain_in = round(p_mm / MM_PER_INCH, 4)
                snow_in = 0.0

        records.append(
            {
                "time": t_str,
                "wind_mph": round(float(wind_ms) * MS_TO_MPH, 2) if wind_ms is not None else None,
                "wind_direction_deg": round(float(wind_dir), 1) if wind_dir is not None else None,
                "rain_in_per_hr": rain_in,
                "snow_in_per_hr": snow_in,
                "temperature_f": round(float(temp_c) * 9.0 / 5.0 + 32.0, 1) if temp_c is not None else None,
                "weather_code": _met_symbol_to_wmo(symbol_code),
            }
        )

    return {
        "latitude": grid_lat,
        "longitude": grid_lon,
        "provider": "MET Norway",
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "unit_assumptions": {
            "wind_mph": "MET Norway instant wind_speed (m/s) * 2.236936",
            "rain_in_per_hr": "MET Norway next_1_hours precipitation_amount (mm) / 25.4",
            "snow_in_per_hr": "MET Norway snow precipitation (mm SWE -> cm at 10:1) / 2.54",
        },
        "hourly": records,
    }


def _fallback_met_norway_chunk(
    session: requests.Session,
    chunk: list[tuple[float, float]],
    forecast_hours: int,
    primary_error: str,
    forecasts_by_cell: dict[tuple[float, float], dict[str, Any]],
    errors_by_cell: dict[tuple[float, float], str],
) -> None:
    logger.warning("Open-Meteo unavailable (%s); falling back to MET Norway for %d cell(s).", primary_error, len(chunk))
    with ThreadPoolExecutor(max_workers=min(6, max(1, len(chunk)))) as pool:
        future_map = {
            pool.submit(_fetch_met_norway_forecast, session, cell[0], cell[1], forecast_hours): cell
            for cell in chunk
        }
        for future in as_completed(future_map):
            cell = future_map[future]
            try:
                parsed = future.result()
                cache_key = f"openmeteo:v2:{cell[0]}:{cell[1]}:{forecast_hours}"
                cache.set(cache_key, parsed, CACHE_TTL_SECONDS)
                forecasts_by_cell[cell] = parsed
            except ExternalAPIError as exc:
                errors_by_cell[cell] = f"{primary_error} Fallback failed: {exc}"


def fetch_hourly_forecasts_batch(
    cells: list[tuple[float, float]],
    forecast_hours: int = 48,
    chunk_size: int = BATCH_CHUNK_SIZE,
) -> tuple[dict[tuple[float, float], dict[str, Any]], dict[tuple[float, float], str]]:
    """
    Fetch hourly forecasts for multiple (lat, lon) grid cells in batched Open-Meteo
    multi-coordinate HTTP requests, reusing Django cache per cell.
    """
    forecasts_by_cell: dict[tuple[float, float], dict[str, Any]] = {}
    errors_by_cell: dict[tuple[float, float], str] = {}

    deduped: list[tuple[float, float]] = []
    seen: set[tuple[float, float]] = set()
    for lat, lon in cells:
        cell = (round(float(lat), 2), round(float(lon), 2))
        if cell not in seen:
            seen.add(cell)
            deduped.append(cell)

    uncached: list[tuple[float, float]] = []
    for cell in deduped:
        cache_key = f"openmeteo:v2:{cell[0]}:{cell[1]}:{forecast_hours}"
        cached = cache.get(cache_key)
        if cached is not None:
            forecasts_by_cell[cell] = cached
        else:
            uncached.append(cell)

    if not uncached:
        return forecasts_by_cell, errors_by_cell

    session = _build_session()
    clamped_hours = max(1, min(int(forecast_hours), 72))

    for idx in range(0, len(uncached), chunk_size):
        chunk = uncached[idx : idx + chunk_size]
        params = {
            "latitude": ",".join(str(c[0]) for c in chunk),
            "longitude": ",".join(str(c[1]) for c in chunk),
            "hourly": "wind_speed_10m,wind_direction_10m,rain,snowfall,temperature_2m,weather_code",
            "wind_speed_unit": "mph",
            "precipitation_unit": "mm",
            "temperature_unit": "fahrenheit",
            "timezone": "UTC",
            "forecast_hours": clamped_hours,
        }
        try:
            resp = session.get(OPEN_METEO_URL, params=params, timeout=(4, 8))
        except requests.RequestException as exc:
            logger.error("Open-Meteo batch request failed: %s", exc.__class__.__name__)
            _fallback_met_norway_chunk(
                session,
                chunk,
                forecast_hours,
                "Failed to reach Open-Meteo weather forecast service.",
                forecasts_by_cell,
                errors_by_cell,
            )
            continue

        if resp.status_code != 200:
            _fallback_met_norway_chunk(
                session,
                chunk,
                forecast_hours,
                f"Open-Meteo returned HTTP {resp.status_code}.",
                forecasts_by_cell,
                errors_by_cell,
            )
            continue

        payload = resp.json()
        items: list[dict[str, Any]]
        if isinstance(payload, list):
            items = payload
        elif isinstance(payload, dict) and len(chunk) == 1:
            items = [payload]
        else:
            items = []

        if len(items) != len(chunk):
            logger.warning(
                "Open-Meteo batch response length mismatch (%d vs %d); falling back to single fetch.",
                len(items),
                len(chunk),
            )
            for cell in chunk:
                try:
                    forecasts_by_cell[cell] = fetch_hourly_forecast(cell[0], cell[1], forecast_hours)
                except ExternalAPIError as exc:
                    errors_by_cell[cell] = str(exc)
            continue

        for cell, item in zip(chunk, items):
            parsed = _parse_openmeteo_location_payload(item, cell[0], cell[1])
            cache_key = f"openmeteo:v2:{cell[0]}:{cell[1]}:{forecast_hours}"
            cache.set(cache_key, parsed, CACHE_TTL_SECONDS)
            forecasts_by_cell[cell] = parsed

    return forecasts_by_cell, errors_by_cell


def match_forecast_to_timestamp(
    hourly_records: list[dict[str, Any]],
    target_iso: str,
    tolerance_seconds: int = MATCH_TOLERANCE_SECONDS,
) -> dict[str, Any]:
    """
    Select the hourly forecast record closest to target_iso within tolerance_seconds.
    Never extrapolates beyond the returned forecast horizon.
    """
    if not hourly_records:
        return {
            "available": False,
            "status": "UNAVAILABLE",
            "reason": "No hourly forecast records returned by provider.",
            "forecast_time": None,
            "wind_mph": None,
            "rain_in_per_hr": None,
            "snow_in_per_hr": None,
            "temperature_f": None,
            "weather_code": None,
        }

    target_dt = _parse_iso_utc(target_iso)
    best_record: Optional[dict[str, Any]] = None
    best_diff = float("inf")

    for rec in hourly_records:
        rec_dt = _parse_iso_utc(rec["time"])
        diff = abs((rec_dt - target_dt).total_seconds())
        if diff < best_diff:
            best_diff = diff
            best_record = rec

    if best_record is None or best_diff > tolerance_seconds:
        return {
            "available": False,
            "status": "OUT_OF_HORIZON",
            "reason": (
                f"Target arrival time is {int(best_diff // 60)} min from nearest forecast "
                f"(exceeds {tolerance_seconds // 60}-min tolerance)."
            ),
            "forecast_time": None,
            "wind_mph": None,
            "rain_in_per_hr": None,
            "snow_in_per_hr": None,
            "temperature_f": None,
            "weather_code": None,
        }

    has_core = (
        best_record.get("wind_mph") is not None
        and best_record.get("rain_in_per_hr") is not None
        and best_record.get("snow_in_per_hr") is not None
    )

    return {
        "available": has_core,
        "status": "AVAILABLE" if has_core else "PARTIAL",
        "reason": None if has_core else "One or more weather parameters missing from provider.",
        "forecast_time": best_record["time"],
        "wind_mph": best_record.get("wind_mph"),
        "wind_direction_deg": best_record.get("wind_direction_deg"),
        "rain_in_per_hr": best_record.get("rain_in_per_hr"),
        "snow_in_per_hr": best_record.get("snow_in_per_hr"),
        "temperature_f": best_record.get("temperature_f"),
        "weather_code": best_record.get("weather_code"),
    }


def enrich_checkpoints_with_weather(
    checkpoints: list[dict[str, Any]],
    forecast_hours: int = 48,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """
    Fetch weather forecasts concurrently for unique checkpoint grid cells and attach
    matched weather + 48h timeline to each checkpoint.
    Returns (enriched_checkpoints, weather_metadata).
    """
    # Deduplicate by rounded 0.01-degree grid cell so overlapping checkpoints share one request
    unique_cells: list[tuple[float, float]] = list(
        {(round(float(cp["latitude"]), 2), round(float(cp["longitude"]), 2)) for cp in checkpoints}
    )

    forecasts_by_cell, errors_by_cell = fetch_hourly_forecasts_batch(
        unique_cells, forecast_hours=forecast_hours
    )

    enriched = []
    available_count = 0
    unavailable_count = 0
    errors = list(errors_by_cell.values())

    for cp in checkpoints:
        cell = (round(float(cp["latitude"]), 2), round(float(cp["longitude"]), 2))
        arrival = cp["estimated_arrival_time"]
        forecast = forecasts_by_cell.get(cell)

        if forecast is not None:
            matched = match_forecast_to_timestamp(forecast["hourly"], arrival)
            cp_copy = {
                **cp,
                "weather": matched,
                "hourly_forecast": forecast["hourly"],
            }
            if matched["available"]:
                available_count += 1
            else:
                unavailable_count += 1
        else:
            unavailable_count += 1
            cp_copy = {
                **cp,
                "weather": {
                    "available": False,
                    "status": "PROVIDER_ERROR",
                    "reason": errors_by_cell.get(cell, "Weather forecast unavailable."),
                    "forecast_time": None,
                    "wind_mph": None,
                    "rain_in_per_hr": None,
                    "snow_in_per_hr": None,
                    "temperature_f": None,
                    "weather_code": None,
                },
                "hourly_forecast": [],
            }
        enriched.append(cp_copy)

    metadata = {
        "provider": "Open-Meteo",
        "forecast_horizon_hours": forecast_hours,
        "available_checkpoints": available_count,
        "unavailable_checkpoints": unavailable_count,
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "errors": errors[:5],
    }
    return enriched, metadata
