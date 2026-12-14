from rest_framework import serializers
from accounts.models import AccountUser


class SignupSerializer(serializers.Serializer):
    full_name = serializers.CharField(min_length=2, max_length=150, trim_whitespace=True)
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(min_length=8, max_length=128, write_only=True)
    confirm_password = serializers.CharField(min_length=8, max_length=128, write_only=True)
    accepted_terms = serializers.BooleanField()

    def validate_email(self, value):
        return value.strip().lower()

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        if not attrs.get("accepted_terms"):
            raise serializers.ValidationError({"accepted_terms": "You must accept the terms."})
        return attrs


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(min_length=1, max_length=128, write_only=True)
    remember_me = serializers.BooleanField(required=False, default=True)

    def validate_email(self, value):
        return value.strip().lower()


class ProfileUpdateSerializer(serializers.Serializer):
    full_name = serializers.CharField(required=False, min_length=2, max_length=150, trim_whitespace=True)
    company_name = serializers.CharField(required=False, allow_blank=True, max_length=150, trim_whitespace=True)
    default_interval_miles = serializers.ChoiceField(required=False, choices=[10, 25, 50])
    default_load_weight_lb = serializers.IntegerField(required=False, min_value=1000, max_value=160000)


class UserPublicSerializer(serializers.ModelSerializer):
    id = serializers.SerializerMethodField()

    class Meta:
        model = AccountUser
        fields = [
            "id",
            "full_name",
            "email",
            "company_name",
            "default_interval_miles",
            "default_load_weight_lb",
            "created_at",
        ]

    def get_id(self, obj):
        return str(obj.pk)
