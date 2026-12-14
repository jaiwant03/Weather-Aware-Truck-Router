from rest_framework import serializers


class CheckpointWeatherInputSerializer(serializers.Serializer):
    distance_from_origin_miles = serializers.FloatField(min_value=0)
    wind_mph = serializers.FloatField(required=False, allow_null=True, min_value=0)
    rain_in_per_hr = serializers.FloatField(required=False, allow_null=True, min_value=0)
    snow_in_per_hr = serializers.FloatField(required=False, allow_null=True, min_value=0)


class RiskAnalyzeRequestSerializer(serializers.Serializer):
    total_distance_miles = serializers.FloatField(min_value=0)
    load_weight_lb = serializers.FloatField(min_value=1, max_value=200000)
    checkpoints = CheckpointWeatherInputSerializer(many=True)
