from django.urls import path
from risk_engine.views import RiskAnalyzeView

urlpatterns = [
    path("analyze/", RiskAnalyzeView.as_view(), name="risk-analyze"),
]
