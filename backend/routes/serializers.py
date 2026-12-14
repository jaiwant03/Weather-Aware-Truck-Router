from rest_framework import serializers


class CoordinateField(serializers.ListField):
    child = serializers.FloatField()

    def validate(self, value):
        value = super().validate(value)
        if len(value) != 2:
            raise serializers.ValidationError("Coordinates must be [longitude, latitude].")
        lon, lat = value[0], value[1]
        if not (-180.0 <= lon <= 180.0) or not (-90.0 <= lat <= 90.0):
            raise serializers.ValidationError("Coordinates out of valid WGS84 bounds.")
        return [float(lon), float(lat)]


class RouteGenerateSerializer(serializers.Serializer):
    origin_name = serializers.CharField(min_length=2, max_length=300, trim_whitespace=True)
    origin_coordinates = CoordinateField(required=False, allow_null=True)
    destination_name = serializers.CharField(min_length=2, max_length=300, trim_whitespace=True)
    destination_coordinates = CoordinateField(required=False, allow_null=True)
    departure_time = serializers.DateTimeField()
    load_weight_lb = serializers.FloatField(min_value=1000, max_value=160000)
    sampling_interval_miles = serializers.ChoiceField(choices=[10, 25, 50], default=25)
