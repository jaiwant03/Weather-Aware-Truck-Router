from rest_framework.response import Response
from rest_framework.views import APIView

from recommendations.engine import recommend_routes
from recommendations.serializers import RecommendationRequestSerializer


class RecommendationGenerateView(APIView):
    """Rank route alternatives using Spotter AI safety-first lexicographical priority."""

    def post(self, request):
        serializer = RecommendationRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = recommend_routes(serializer.validated_data["routes"])
        return Response(result)
