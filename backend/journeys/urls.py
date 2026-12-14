from django.urls import path
from journeys.views import JourneyDetailView, JourneyForecastView, JourneyListView

urlpatterns = [
    path("", JourneyListView.as_view(), name="journey-list"),
    path("<str:journey_id>/", JourneyDetailView.as_view(), name="journey-detail"),
    path("<str:journey_id>/forecast/", JourneyForecastView.as_view(), name="journey-forecast"),
]
