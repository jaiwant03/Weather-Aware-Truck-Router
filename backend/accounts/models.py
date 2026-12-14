from django.contrib.auth.hashers import check_password, make_password
from django.db import models
from django.utils import timezone


class AccountUser(models.Model):
    """MongoDB-backed user account for HaulWise authentication & preferences."""

    full_name = models.CharField(max_length=150)
    email = models.EmailField(unique=True)
    password_hash = models.CharField(max_length=256)
    company_name = models.CharField(max_length=150, blank=True, default="")
    default_interval_miles = models.IntegerField(default=25)
    default_load_weight_lb = models.IntegerField(default=35000)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "account_users"
        indexes = [
            models.Index(fields=["email"], name="idx_account_email"),
        ]

    def set_password(self, raw_password: str):
        self.password_hash = make_password(raw_password)

    def verify_password(self, raw_password: str) -> bool:
        return check_password(raw_password, self.password_hash)


class AuthToken(models.Model):
    """Bearer token persisted in MongoDB for authenticated sessions."""

    user_id = models.CharField(max_length=64)
    token = models.CharField(max_length=128, unique=True)
    remember_me = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "auth_tokens"
        indexes = [
            models.Index(fields=["token"], name="idx_auth_token"),
        ]
