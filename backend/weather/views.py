from rest_framework.response import Response
from rest_framework.views import APIView

from weather.serializers import WeatherCheckpointsRequestSerializer
from weather.service import enrich_checkpoints_with_weather


class WeatherCheckpointsView(APIView):
    """Fetch and match Open-Meteo hourly weather forecasts for route checkpoints."""

    def post(self, request):
        serializer = WeatherCheckpointsRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        checkpoints_input = [
            {
                "index": idx,
                "latitude": cp["latitude"],
                "longitude": cp["longitude"],
                "estimated_arrival_time": cp["estimated_arrival_time"].isoformat(),
            }
            for idx, cp in enumerate(data["checkpoints"])
        ]
        enriched, metadata = enrich_checkpoints_with_weather(
            checkpoints_input,
            forecast_hours=data["forecast_hours"],
        )
        return Response({"metadata": metadata, "checkpoints": enriched})
