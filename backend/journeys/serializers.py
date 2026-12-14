from rest_framework import serializers
from journeys.models import Journey


class JourneyListSerializer(serializers.ModelSerializer):
    id = serializers.SerializerMethodField()
    recommended_route_id = serializers.SerializerMethodField()
    safe_route_available = serializers.SerializerMethodField()
    confidence = serializers.SerializerMethodField()
    primary_distance_miles = serializers.SerializerMethodField()
    primary_duration_display = serializers.SerializerMethodField()

    class Meta:
        model = Journey
        fields = [
            "id",
            "origin_name",
            "origin_coordinates",
            "destination_name",
            "destination_coordinates",
            "departure_time",
            "load_weight_lb",
            "sampling_interval_miles",
            "alternatives_count",
            "recommended_route_id",
            "safe_route_available",
            "confidence",
            "primary_distance_miles",
            "primary_duration_display",
            "created_at",
        ]

    def get_id(self, obj):
        return str(obj.pk)

    def get_recommended_route_id(self, obj):
        return (obj.recommendation or {}).get("recommended_route_id")

    def get_safe_route_available(self, obj):
        return (obj.recommendation or {}).get("safe_route_available", False)

    def get_confidence(self, obj):
        return (obj.recommendation or {}).get("confidence", "LOW")

    def _get_primary_route(self, obj):
        rec_id = (obj.recommendation or {}).get("recommended_route_id")
        routes = obj.routes or []
        for r in routes:
            if r.get("route_id") == rec_id:
                return r
        return routes[0] if routes else None

    def get_primary_distance_miles(self, obj):
        r = self._get_primary_route(obj)
        return r.get("distance_miles") if r else None

    def get_primary_duration_display(self, obj):
        r = self._get_primary_route(obj)
        return r.get("duration_display") if r else None


class JourneyDetailSerializer(serializers.ModelSerializer):
    id = serializers.SerializerMethodField()

    class Meta:
        model = Journey
        fields = [
            "id",
            "origin_name",
            "origin_coordinates",
            "destination_name",
            "destination_coordinates",
            "departure_time",
            "load_weight_lb",
            "sampling_interval_miles",
            "alternatives_count",
            "limitation_note",
            "routes",
            "recommendation",
            "weather_metadata",
            "created_at",
        ]

    def get_id(self, obj):
        return str(obj.pk)
