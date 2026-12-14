from rest_framework.response import Response
from rest_framework.views import APIView

from risk_engine.engine import aggregate_route_risk, evaluate_checkpoint_risk
from risk_engine.serializers import RiskAnalyzeRequestSerializer


class RiskAnalyzeView(APIView):
    """Analyze checkpoint weather metrics and compute distance-weighted route risk."""

    def post(self, request):
        serializer = RiskAnalyzeRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        load_weight = data["load_weight_lb"]
        evaluated_checkpoints = []
        for idx, cp in enumerate(data["checkpoints"]):
            risk = evaluate_checkpoint_risk(
                wind_mph=cp.get("wind_mph"),
                rain_in_per_hr=cp.get("rain_in_per_hr"),
                snow_in_per_hr=cp.get("snow_in_per_hr"),
                load_weight_lb=load_weight,
            )
            evaluated_checkpoints.append(
                {
                    "index": idx,
                    "distance_from_origin_miles": cp["distance_from_origin_miles"],
                    "weather": {
                        "wind_mph": cp.get("wind_mph"),
                        "rain_in_per_hr": cp.get("rain_in_per_hr"),
                        "snow_in_per_hr": cp.get("snow_in_per_hr"),
                    },
                    "risk": risk,
                }
            )

        summary = aggregate_route_risk(
            total_distance_miles=data["total_distance_miles"],
            checkpoints=evaluated_checkpoints,
            load_weight_lb=load_weight,
        )

        return Response(
            {
                "load_weight_lb": load_weight,
                "risk_summary": summary,
                "checkpoints": evaluated_checkpoints,
            }
        )
