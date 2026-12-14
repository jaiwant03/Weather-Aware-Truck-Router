from datetime import datetime, timezone

from django.conf import settings
from django.db import connections
from django.urls import include, path
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthCheckView(APIView):
    """Verify service health, MongoDB connectivity, and required environment configuration."""

    throttle_classes = []

    def get(self, request):
        db_ok = False
        db_error = None
        try:
            conn = connections["default"]
            conn.ensure_connection()
            conn.database.command("ping")
            db_ok = True
        except Exception as exc:
            db_error = exc.__class__.__name__

        mapbox_configured = bool(getattr(settings, "MAPBOX_ACCESS_TOKEN", ""))

        payload = {
            "status": "healthy" if db_ok else "degraded",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "database": {
                "engine": "django-mongodb-backend",
                "connected": db_ok,
                "error": db_error,
            },
            "services": {
                "mapbox_configured": mapbox_configured,
                "open_meteo": "public_api",
            },
        }
        http_status = status.HTTP_200_OK if db_ok else status.HTTP_503_SERVICE_UNAVAILABLE
        return Response(payload, status=http_status)


urlpatterns = [
    path("api/health/", HealthCheckView.as_view(), name="health-check"),
    path("api/geocoding/", include("geocoding.urls")),
    path("api/routes/", include("routes.urls")),
    path("api/weather/", include("weather.urls")),
    path("api/risk/", include("risk_engine.urls")),
    path("api/recommendations/", include("recommendations.urls")),
    path("api/journeys/", include("journeys.urls")),
    path("api/auth/", include("accounts.urls")),
]
