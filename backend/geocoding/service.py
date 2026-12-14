import logging
from urllib.parse import quote

import requests
from django.conf import settings
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from common.exceptions import ConfigurationError, ExternalAPIError

logger = logging.getLogger("spotter.geocoding")

MAPBOX_GEOCODING_URL = "https://api.mapbox.com/geocoding/v5/mapbox.places/{query}.json"


def _build_session() -> requests.Session:
    session = requests.Session()
    retry = Retry(
        total=2,
        backoff_factor=0.3,
        status_forcelist=(500, 502, 503, 504),
        allowed_methods=("GET",),
    )
    adapter = HTTPAdapter(max_retries=retry)
    session.mount("https://", adapter)
    return session


def search_places(query: str, limit: int = 5, country: str = "us") -> list[dict]:
    """
    Search places using Mapbox Geocoding API v5.
    Raises ConfigurationError if MAPBOX_ACCESS_TOKEN is not configured.
    Raises ExternalAPIError on upstream failure.
    """
    token = getattr(settings, "MAPBOX_ACCESS_TOKEN", "")
    if not token:
        raise ConfigurationError(
            "MAPBOX_ACCESS_TOKEN is not configured on the server.",
            code="missing_mapbox_token",
        )

    encoded_query = quote(query.strip())
    url = MAPBOX_GEOCODING_URL.format(query=encoded_query)
    params = {
        "access_token": token,
        "limit": max(1, min(int(limit), 10)),
        "autocomplete": "true",
        "types": "place,locality,postcode,address,poi",
    }
    if country:
        params["country"] = country

    session = _build_session()
    try:
        resp = session.get(url, params=params, timeout=10)
    except requests.RequestException as exc:
        logger.error("Mapbox Geocoding request failed: %s", exc.__class__.__name__)
        raise ExternalAPIError(
            service="Mapbox Geocoding",
            message="Failed to reach Mapbox Geocoding service.",
        ) from exc

    if resp.status_code == 401:
        raise ExternalAPIError(
            service="Mapbox Geocoding",
            message="Mapbox access token was rejected.",
            status_code=502,
        )
    if resp.status_code != 200:
        raise ExternalAPIError(
            service="Mapbox Geocoding",
            message=f"Upstream returned status {resp.status_code}.",
        )

    payload = resp.json()
    features = payload.get("features") or []
    results = []
    for feat in features:
        center = feat.get("center") or []
        if len(center) != 2:
            continue
        results.append(
            {
                "id": feat.get("id"),
                "place_name": feat.get("place_name"),
                "text": feat.get("text"),
                "coordinates": [float(center[0]), float(center[1])],
                "longitude": float(center[0]),
                "latitude": float(center[1]),
            }
        )
    return results
