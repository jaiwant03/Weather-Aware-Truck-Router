from django.urls import path
from geocoding.views import GeocodingSearchView

urlpatterns = [
    path("search/", GeocodingSearchView.as_view(), name="geocoding-search"),
]
