from django.urls import path
from recommendations.views import RecommendationGenerateView

urlpatterns = [
    path("generate/", RecommendationGenerateView.as_view(), name="recommendations-generate"),
]
