import logging
import secrets
from bson import ObjectId
from bson.errors import InvalidId
from django.db import DatabaseError
from pymongo.errors import PyMongoError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import AccountUser, AuthToken
from accounts.serializers import (
    LoginSerializer,
    ProfileUpdateSerializer,
    SignupSerializer,
    UserPublicSerializer,
)
from common.exceptions import AppBaseError, DatabaseUnavailableError

logger = logging.getLogger("spotter.accounts")


def _extract_bearer_token(request) -> str | None:
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        return auth[7:].strip() or None
    return None


def _resolve_user_from_request(request) -> AccountUser:
    token_str = _extract_bearer_token(request)
    if not token_str:
        raise AppBaseError("Authentication required.", code="unauthorized", status_code=401)

    try:
        tok = AuthToken.objects.filter(token=token_str).first()
        if not tok:
            raise AppBaseError("Invalid or expired session token.", code="unauthorized", status_code=401)
        user = AccountUser.objects.filter(pk=ObjectId(tok.user_id)).first()
    except (DatabaseError, PyMongoError) as exc:
        raise DatabaseUnavailableError("Unable to verify session in MongoDB.") from exc
    except (InvalidId, TypeError) as exc:
        raise AppBaseError("Invalid session user.", code="unauthorized", status_code=401) from exc

    if not user:
        raise AppBaseError("User account no longer exists.", code="unauthorized", status_code=401)
    return user


class SignupView(APIView):
    def post(self, request):
        serializer = SignupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            if AccountUser.objects.filter(email=data["email"]).exists():
                return Response(
                    {"error": "An account with this email already exists.", "code": "email_exists"},
                    status=status.HTTP_409_CONFLICT,
                )

            user = AccountUser(
                full_name=data["full_name"],
                email=data["email"],
            )
            user.set_password(data["password"])
            user.save()

            token_val = secrets.token_urlsafe(32)
            AuthToken.objects.create(user_id=str(user.pk), token=token_val, remember_me=True)
        except (DatabaseError, PyMongoError) as exc:
            logger.error("Signup MongoDB failure: %s", exc.__class__.__name__)
            raise DatabaseUnavailableError("Unable to create account in MongoDB.") from exc

        return Response(
            {"token": token_val, "user": UserPublicSerializer(user).data},
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            user = AccountUser.objects.filter(email=data["email"]).first()
        except (DatabaseError, PyMongoError) as exc:
            logger.error("Login MongoDB failure: %s", exc.__class__.__name__)
            raise DatabaseUnavailableError("Unable to verify credentials in MongoDB.") from exc

        if not user or not user.verify_password(data["password"]):
            return Response(
                {"error": "Invalid email or password.", "code": "invalid_credentials"},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        try:
            token_val = secrets.token_urlsafe(32)
            AuthToken.objects.create(
                user_id=str(user.pk),
                token=token_val,
                remember_me=data.get("remember_me", True),
            )
        except (DatabaseError, PyMongoError) as exc:
            raise DatabaseUnavailableError("Unable to create session token.") from exc

        return Response({"token": token_val, "user": UserPublicSerializer(user).data})


class LogoutView(APIView):
    def post(self, request):
        token_str = _extract_bearer_token(request)
        if token_str:
            try:
                AuthToken.objects.filter(token=token_str).delete()
            except (DatabaseError, PyMongoError):
                pass
        return Response({"logged_out": True})


class MeView(APIView):
    def get(self, request):
        user = _resolve_user_from_request(request)
        return Response({"user": UserPublicSerializer(user).data})

    def patch(self, request):
        user = _resolve_user_from_request(request)
        serializer = ProfileUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        for field, val in serializer.validated_data.items():
            setattr(user, field, val)
        try:
            user.save()
        except (DatabaseError, PyMongoError) as exc:
            raise DatabaseUnavailableError("Unable to update profile in MongoDB.") from exc
        return Response({"user": UserPublicSerializer(user).data})
