from rest_framework.response import Response
from rest_framework.views import APIView

from geocoding.serializers import GeocodingSearchSerializer
from geocoding.service import search_places


class GeocodingSearchView(APIView):
    """Autocomplete and geocode origin/destination queries via Mapbox."""

    def post(self, request):
        serializer = GeocodingSearchSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        results = search_places(
            query=data["query"],
            limit=data["limit"],
            country=data["country"],
        )
        return Response({"query": data["query"], "results": results})
