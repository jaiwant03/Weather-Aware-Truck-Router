# Spotter AI — Weather-Aware Truck Routing System

A production-quality, safety-first commercial truck route planning application that evaluates driving route alternatives against real-time corridor weather forecasts, checkpoint arrival times, and load-dependent safety rules.

---

## Features

- **Safety-First Route Recommendation**: Prioritizes driver and cargo safety over travel speed using strict lexicographical ranking (`NO_TRAVEL` exclusion → fewest Severe miles → fewest High miles → lowest average risk → shortest travel time).
- **Load-Dependent Wind Rules**: Applies commercial truck load overrides (`> 30,000 lb` at `45–54 mph` → `NO_TRAVEL`; `> 40,000 lb` at `35–44 mph` → `SEVERE`; `>= 55 mph` → `NO_TRAVEL` for all loads).
- **Real Mapbox Integration**: Autocomplete geocoding and up to 3 actual driving route alternatives with full GeoJSON geometry and per-segment duration annotations (no fabricated routes).
- **Checkpoint Weather Sampling**: Samples routes at `10`, `25`, or `50` mile intervals, interpolates coordinates and cumulative travel durations, and matches Open-Meteo hourly forecasts (`0–48h`) with coordinate-grid caching.
- **Interactive Mapbox GL JS & 0–48h Forecast Slider**: Visualizes route alternatives, recommended route highlights, risk-colored corridor segments, measured checkpoint markers, and a real weather-intensity heatmap driven by retrieved wind/rain/snow data.
- **MongoDB Atlas Persistence**: Stores journeys, route alternatives, checkpoints, risk analyses, and recommendations via the official **Django MongoDB Backend** (`django-mongodb-backend`).

---

## Technology Stack

- **Frontend**: React 18, Vite 6, React Router, Axios, Mapbox GL JS, Recharts, Lucide React, CSS3 & CSS Modules (no Tailwind CSS, no Bootstrap).
- **Backend**: Python 3.13, Django 6.1, Django REST Framework, `django-cors-headers`, Gunicorn, WhiteNoise.
- **Database**: MongoDB Atlas via `django-mongodb-backend`.
- **External APIs**: Mapbox Geocoding API v5, Mapbox Directions API v5, Open-Meteo Forecast API.

---

## Folder Structure

```text
Weather-aware-truck-routing/
├── backend/
│   ├── configuration/        # Django settings, URLs, WSGI, health check
│   ├── common/               # Exceptions, structured logging, geo math
│   ├── geocoding/            # Mapbox Geocoding service & endpoint
│   ├── routes/               # Mapbox Directions, checkpoint sampling, orchestration
│   ├── weather/              # Open-Meteo client, caching, unit conversions
│   ├── risk_engine/          # Thresholds, load overrides, distance-weighted aggregation
│   ├── recommendations/      # Lexicographical safety ranking engine
│   ├── journeys/             # MongoDB Journey model, history & forecast endpoints
│   ├── build.sh              # Render build script
│   ├── manage.py
│   ├── pytest.ini
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api/              # Axios client & API helpers
│   │   ├── components/       # AppShell, PlannerForm, RouteMap, ForecastSlider, etc.
│   │   ├── pages/            # Dashboard, Planner, JourneyDetail, History
│   │   ├── styles/           # CSS3 design tokens & global styles
│   │   ├── test/             # Vitest + React Testing Library suite
│   │   └── utils/            # Risk thresholds, client slice evaluator, formatters
│   ├── index.html
│   ├── package.json
│   ├── vercel.json           # SPA routing rewrite
│   ├── vite.config.js
│   └── .env.example
├── render.yaml               # Render Web Service blueprint
├── .gitignore
└── README.md
```

---

## Prerequisites (Windows)

- Python 3.12+ (tested on Python 3.13.3)
- Node.js 20+ and npm (tested on Node v22.23.2 / npm 10.9.8)
- MongoDB Atlas cluster (or local MongoDB 7+)
- Mapbox Access Token (`pk.*`)

---

## Windows Installation & Local Development

### 1. Backend Setup

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend\.env with your MONGODB_URI, MAPBOX_ACCESS_TOKEN, and DJANGO_SECRET_KEY
python manage.py migrate
python manage.py runserver 8000
```

### 2. Frontend Setup

```powershell
cd frontend
npm install
Copy-Item .env.example .env
# Edit frontend\.env with your VITE_MAPBOX_ACCESS_TOKEN
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api/*` requests to `http://localhost:8000` in development.

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description |
| --- | --- |
| `DJANGO_SECRET_KEY` | Strong random Django secret key |
| `DEBUG` | `True` locally, `False` in production |
| `ALLOWED_HOSTS` | Comma-separated hostnames (e.g., `.onrender.com`) |
| `MONGODB_URI` | MongoDB Atlas SRV connection string |
| `MONGODB_DATABASE` | Target MongoDB database name (`spotter_weather_routing`) |
| `MAPBOX_ACCESS_TOKEN` | Mapbox token for server-side Geocoding & Directions |
| `FRONTEND_URL` | Allowed CORS origin (e.g., `https://your-app.vercel.app`) |

### Frontend (`frontend/.env`)

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | Backend API base URL including `/api` |
| `VITE_MAPBOX_ACCESS_TOKEN` | Mapbox public token for Mapbox GL JS map rendering |

---

## REST API Documentation

- `GET /api/health/` — Health & MongoDB connectivity status
- `POST /api/geocoding/search/` — Place autocomplete via Mapbox Geocoding
- `POST /api/routes/generate/` — End-to-end route generation, checkpoint sampling, weather enrichment, risk aggregation, recommendation, and MongoDB persistence
- `POST /api/weather/checkpoints/` — Fetch & match Open-Meteo hourly forecasts for checkpoints
- `POST /api/risk/analyze/` — Evaluate checkpoint & distance-weighted route risk
- `POST /api/recommendations/generate/` — Rank route alternatives using Spotter AI safety priority
- `GET /api/journeys/` — List saved journeys
- `GET /api/journeys/{id}/` — Retrieve a saved journey
- `DELETE /api/journeys/{id}/` — Delete a saved journey
- `GET /api/journeys/{id}/forecast/?hour=0..48` — Retrieve 0–48h forecast slice for a journey

---

## Testing Commands

### Backend (`pytest`)
```powershell
cd backend
.\venv\Scripts\python.exe -m pytest -v
```

### Frontend (`vitest` & production build)
```powershell
cd frontend
npm test
npm run build
```

---

## Deployment

### Backend on Render
1. Connect this repository to Render or use `render.yaml`.
2. Root directory: `backend`
3. Build command: `./build.sh`
4. Start command: `gunicorn configuration.wsgi:application --bind 0.0.0.0:$PORT --workers 2 --timeout 60`
5. Health check path: `/api/health/`
6. Set `MONGODB_URI`, `MONGODB_DATABASE`, `MAPBOX_ACCESS_TOKEN`, `FRONTEND_URL`, `DJANGO_SECRET_KEY`, `ALLOWED_HOSTS`, `DEBUG=False`.

### Frontend on Vercel
1. Import repository in Vercel with Root Directory set to `frontend`.
2. Framework Preset: `Vite` (`npm run build`, output `dist`).
3. `frontend/vercel.json` handles SPA client-side routing rewrites.
4. Set `VITE_API_BASE_URL` (pointing to your Render URL + `/api`) and `VITE_MAPBOX_ACCESS_TOKEN`.

---

## Known API & Forecast Limitations

- **Route Alternatives**: Mapbox Directions returns up to 3 alternatives when distinct corridors exist; on corridors with fewer alternatives, only actual returned routes are shown.
- **Precipitation Intensity**: Open-Meteo provides hourly `rain` (mm) and `snowfall` (cm) totals; the backend converts these to mean hourly intensity (`in/hr`) assuming a uniform rate over each 1-hour bucket.
- **Forecast Horizon**: Open-Meteo forecasts are matched within a 90-minute tolerance across the 0–48h window. Checkpoints outside the horizon or with missing parameters are marked `UNKNOWN` / unassessed rather than `LOW`.
