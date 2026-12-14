from rest_framework import serializers


class WeatherCheckpointItemSerializer(serializers.Serializer):
    latitude = serializers.FloatField(min_value=-90, max_value=90)
    longitude = serializers.FloatField(min_value=-180, max_value=180)
    estimated_arrival_time = serializers.DateTimeField()


class WeatherCheckpointsRequestSerializer(serializers.Serializer):
    checkpoints = WeatherCheckpointItemSerializer(many=True, min_length=1, max_length=250)
    forecast_hours = serializers.IntegerField(required=False, default=48, min_value=1, max_value=48)
