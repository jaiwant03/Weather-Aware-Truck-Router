from django.urls import path
from routes.views import RouteGenerateView

urlpatterns = [
    path("generate/", RouteGenerateView.as_view(), name="routes-generate"),
]
