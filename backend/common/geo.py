import math

EARTH_RADIUS_MILES = 3958.7613


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance in statute miles between two WGS84 coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_MILES * c


def interpolate_coord(coord_a: list[float], coord_b: list[float], fraction: float) -> list[float]:
    """
    Linearly interpolate between two [lon, lat] coordinates.
    Returns [round(lon, 6), round(lat, 6)].
    """
    t = max(0.0, min(1.0, fraction))
    lon = coord_a[0] + (coord_b[0] - coord_a[0]) * t
    lat = coord_a[1] + (coord_b[1] - coord_a[1]) * t
    return [round(lon, 6), round(lat, 6)]


def cumulative_distances_miles(coords: list[list[float]]) -> list[float]:
    """Return cumulative distance in miles for each vertex in a [lon, lat] polyline."""
    if not coords:
        return []
    distances = [0.0]
    for idx in range(1, len(coords)):
        prev_lon, prev_lat = coords[idx - 1][0], coords[idx - 1][1]
        curr_lon, curr_lat = coords[idx][0], coords[idx][1]
        segment = haversine_miles(prev_lat, prev_lon, curr_lat, curr_lon)
        distances.append(distances[-1] + segment)
    return distances


def format_duration_minutes(minutes: float) -> str:
    """Format duration in minutes to a human-readable string like '5h 22m'."""
    total_mins = max(0, int(round(minutes)))
    hours, mins = divmod(total_mins, 60)
    if hours == 0:
        return f"{mins}m"
    if mins == 0:
        return f"{hours}h"
    return f"{hours}h {mins}m"
