from unittest.mock import MagicMock, patch
from bson import ObjectId
from rest_framework.test import APIClient

from accounts.models import AccountUser


def test_signup_validation_mismatch():
    client = APIClient()
    resp = client.post(
        "/api/auth/signup/",
        {
            "full_name": "Alex Rivera",
            "email": "alex@haulwise.io",
            "password": "Password123!",
            "confirm_password": "DifferentPassword!",
            "accepted_terms": True,
        },
        format="json",
    )
    assert resp.status_code == 400


@patch("accounts.views.AuthToken.objects.create")
@patch("accounts.views.AccountUser.save")
@patch("accounts.views.AccountUser.objects.filter")
def test_signup_and_login_flow(mock_filter, mock_save, mock_token_create):
    mock_filter.return_value.exists.return_value = False
    client = APIClient()
    resp = client.post(
        "/api/auth/signup/",
        {
            "full_name": "Alex Rivera",
            "email": "alex@haulwise.io",
            "password": "Password123!",
            "confirm_password": "Password123!",
            "accepted_terms": True,
        },
        format="json",
    )
    assert resp.status_code == 201
    body = resp.json()
    assert "token" in body
    assert body["user"]["email"] == "alex@haulwise.io"
    assert "password_hash" not in body["user"]


@patch("accounts.views.AccountUser.objects.filter")
def test_login_invalid_credentials(mock_filter):
    user = AccountUser(pk=ObjectId(), full_name="Alex", email="alex@haulwise.io")
    user.set_password("CorrectPass123")
    mock_filter.return_value.first.return_value = user

    client = APIClient()
    resp = client.post(
        "/api/auth/login/",
        {"email": "alex@haulwise.io", "password": "WrongPassword"},
        format="json",
    )
    assert resp.status_code == 401
    assert resp.json()["code"] == "invalid_credentials"
