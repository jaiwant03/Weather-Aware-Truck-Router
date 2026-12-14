from rest_framework import serializers


class RecommendationRequestSerializer(serializers.Serializer):
    routes = serializers.ListField(
        child=serializers.DictField(),
        min_length=1,
        max_length=5,
    )
