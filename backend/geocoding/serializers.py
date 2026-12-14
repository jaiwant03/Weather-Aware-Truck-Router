from rest_framework import serializers


class GeocodingSearchSerializer(serializers.Serializer):
    query = serializers.CharField(min_length=2, max_length=200, trim_whitespace=True)
    limit = serializers.IntegerField(required=False, default=5, min_value=1, max_value=10)
    country = serializers.CharField(required=False, default="us", allow_blank=True, max_length=10)
