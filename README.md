# Spotter AI — Weather-Aware Truck Routing System

A production-quality, safety-first commercial truck route planning application that evaluates driving route alternatives against real-time corridor weather forecasts, checkpoint arrival times, and load-dependent safety rules.

---

## Project Overview

Spotter AI recommends the safest commercial trucking route between an origin and destination by combining:
- Real driving route alternatives from **Mapbox Directions API** (up to 3 distinct corridors)
- Road-distance checkpoint sampling (`10`, `25`, or `50` miles, including origin, destination, and final partial segments)
- Per-checkpoint **Open-Meteo** hourly weather forecasts matched to each checkpoint's individual estimated arrival time (ETA)
- Exact weather risk thresholds and load-dependent wind overrides
- Distance-weighted consecutive-segment risk aggregation and lexicographical safety-first route ranking
- Persistent journey storage in **MongoDB Atlas** via the official **Django MongoDB Backend**

---

## Technology Stack

- **Frontend**: React 18, Vite 6, React Router, Axios, Mapbox GL JS, Recharts, Lucide React, CSS3 & CSS Modules (no Tailwind CSS, no Bootstrap)
- **Backend**: Python 3.13, Django 6.1, Django REST Framework, `django-cors-headers`, Gunicorn, WhiteNoise
- **Database**: MongoDB Atlas via `django-mongodb-backend`
- **External APIs**: Mapbox Geocoding API v5, Mapbox Directions API v5, Open-Meteo Forecast API

---

## Setup Instructions (Windows)

### Backend
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Populate MONGODB_URI, MAPBOX_ACCESS_TOKEN, DJANGO_SECRET_KEY in backend\.env
python manage.py migrate
python manage.py runserver 8000
```

### Frontend
```powershell
cd frontend
npm install
Copy-Item .env.example .env
# Populate VITE_MAPBOX_ACCESS_TOKEN in frontend\.env
npm run dev
```

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Description |
| --- | --- |
| `DJANGO_SECRET_KEY` | Django cryptographic secret key |
| `DEBUG` | `True` locally, `False` in production |
| `ALLOWED_HOSTS` | Allowed hostnames (e.g., `.onrender.com`) |
| `MONGODB_URI` | MongoDB Atlas SRV URI |
| `MONGODB_DATABASE` | Target database name (`spotter_weather_routing`) |
| `MAPBOX_ACCESS_TOKEN` | Mapbox token for server-side Geocoding & Directions |
| `FRONTEND_URL` | Allowed CORS origin |

### Frontend (`frontend/.env`)
| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | Backend REST API base URL (e.g., `http://localhost:8000/api`) |
| `VITE_MAPBOX_ACCESS_TOKEN` | Mapbox public token for Mapbox GL JS |

---

## Routing API Integration

- Uses **Mapbox Directions API v5** (`alternatives=true`, `geometries=geojson`, `overview=full`, `annotations=duration,distance`).
- **Three-Route Discovery & Deduplication**:
  - Requests all available alternatives from Mapbox.
  - When fewer than 3 distinct routes are returned, queries up to 4 bounded perpendicular corridor waypoints (`origin -> waypoint -> destination`) to discover genuine alternative highway corridors.
  - Validates endpoint connectivity and eliminates duplicate/overlapping routes (>80% spatial point overlap within 2.5 miles).
  - Caches route responses for 15 minutes to conserve Mapbox quota.
  - Never fabricates synthetic routes; if fewer than 3 genuine alternatives exist, returns available routes with an explanation.
- **Checkpoint Sampling & ETA**:
  - Samples checkpoints along cumulative road geometry at `10`, `25`, or `50` miles, always including `ORIGIN` and `DESTINATION` (with exact final partial segment distance).
  - Calculates `Checkpoint ETA = Departure Datetime + Cumulative Travel Duration`, preferring Mapbox `annotation.duration` per segment and falling back to distance-proportional duration if annotations are absent.

---

## Weather API Integration & Units

- Uses **Open-Meteo Forecast API** (`hourly=wind_speed_10m,rain,snowfall,temperature_2m,weather_code`, `forecast_hours=48`, `timezone=UTC`).
- Concurrent grid-cell fetching (`0.01°` deduplication + 15-minute Django cache).
- **Units & Conversions** (`backend/common/units.py`):
  - Wind: `mph` (`wind_speed_unit=mph`; helpers provided for `km/h * 0.621371` and `m/s * 2.236936`)
  - Rain: `in/hr` (`mm / 25.4` over Open-Meteo's 1-hour liquid rain bucket)
  - Snow: `in/hr` (`cm / 2.54` over Open-Meteo's 1-hour snowfall depth bucket)
  - Distance: `miles` (`meters / 1609.344`), Load: `pounds (lb)` (`kg * 2.20462262`)
- **Missing Data Policy**: Missing weather values are never replaced with `0` or classified as `LOW`. Unmatched or out-of-horizon checkpoints (>90 min from nearest hourly bucket) are classified `UNKNOWN` and tracked as `unassessed_miles`.

---

## Risk Calculation & Load Rules

### Thresholds & Documented Boundary Interpretation

| Condition | Low (1) | Moderate (2) | High (3) | Severe (4) | No Travel (5) |
| --- | --- | --- | --- | --- | --- |
| **Wind (mph)** | `< 25` | `25 <= w < 35` | `35 <= w < 45` | `45 <= w < 55` | `>= 55` |
| **Rain (in/hr)** | `< 0.10` | `0.10 <= r < 0.25` | `0.25 <= r < 0.50` | `0.50 <= r <= 1.00` | `> 1.00` |
| **Snow (in/hr)** | `< 0.5` | `0.5 <= s < 1.0` | `1.0 <= s < 2.0` | `2.0 <= s <= 3.0` | `> 3.0` |

*Documented conservative boundary convention*: Lower bounds are inclusive (`>=`) except where overlapping upper bounds exist (`1.00 in/hr` rain and `3.0 in/hr` snow are `SEVERE`; strictly above is `NO_TRAVEL`).

Base checkpoint risk = `max(wind_risk, rain_risk, snow_risk)`.

### Load-Based Wind Overrides
1. `Wind >= 55 mph` → `NO_TRAVEL` for every load weight.
2. `45 <= Wind < 55 mph` and `load > 30,000 lb` → `NO_TRAVEL` (strict `>`; `30,000 lb` does not trigger).
3. `35 <= Wind < 45 mph` and `load > 40,000 lb` → at least `SEVERE` (strict `>`; `40,000 lb` does not trigger).

Final checkpoint risk = `max(base_weather_risk, load_adjusted_wind_risk)`.

---

## Average Risk & Segment Aggregation Formula

- Every consecutive checkpoint pair `(i, i+1)` defines a road segment of exact distance `d_{i+1} - d_i` miles (the final partial segment uses its true distance, never the full sampling interval).
- **Documented conservative segment rule**: Each segment is assigned the higher risk of its two endpoint checkpoints (`max(risk_i, risk_{i+1})`). If either endpoint is `UNKNOWN` (and neither is `NO_TRAVEL`), the segment is counted under `unassessed_miles`.
- **Distance-Weighted Average Risk**:
  `Average Risk = ((Low miles * 1) + (Moderate miles * 2) + (High miles * 3) + (Severe miles * 4) + (No Travel miles * 5)) / Total classified miles`
- Full floating-point precision is preserved internally and rounded only for display.

---

## Recommendation Algorithm

1. Exclude any route with `no_travel_miles > 0` from safe recommendations.
2. Exclude any route with incomplete weather coverage (`unassessed_miles > 0`) from safe recommendations.
3. Rank eligible routes lexicographically by:
   `(severe_miles, high_miles, average_risk, duration_seconds)`
4. If no safe route exists, display: *"No safe route available for the selected departure time and load weight."* and advise adjusting departure time or load weight.

---

## Weather Heatmap & 0–48h Forecast Slider

- **Journey Risk Analysis** (route cards, totals, recommendation) is anchored to each checkpoint's individual **estimated arrival time**.
- **Weather Heatmap & Forecast Slider (`0–48h`, step `1h`)** visualizes real retrieved Open-Meteo conditions (`Combined Risk`, `Wind`, `Rain`, or `Snow`) at `+N` hours from the analysis reference time (`created_at`), updating Mapbox GeoJSON sources in place without recreating the map or mutating the saved journey recommendation.

---

## Testing & Deployment

- **Backend**: `cd backend && .\venv\Scripts\python.exe -m pytest -v`
- **Frontend**: `cd frontend && npm test && npm run build`
- **Render (Backend)**: Configured via `render.yaml` (`gunicorn configuration.wsgi:application --bind 0.0.0.0:$PORT --workers 2 --timeout 60`, health check `/api/health/`).
- **Vercel (Frontend)**: Root directory `frontend`, Vite build (`dist`), SPA fallback via `frontend/vercel.json`.

---

## Known API Limitations

- On sparse road networks, fewer than 3 distinct highway corridors may exist even after intermediate-waypoint discovery; available routes are shown with an explicit notice.
- Open-Meteo provides hourly precipitation totals (`rain` in mm, `snowfall` in cm), converted to mean hourly intensity (`in/hr`) over each 1-hour bucket, with a 48-hour forecast horizon.
