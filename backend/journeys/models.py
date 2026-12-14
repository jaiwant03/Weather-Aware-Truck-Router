from django.db import models
from django.utils import timezone


class Journey(models.Model):
    """
    Persistent MongoDB document for a completed weather-aware truck route analysis.
    Stored via the official Django MongoDB Backend.
    """

    origin_name = models.CharField(max_length=300)
    origin_coordinates = models.JSONField()  # [lon, lat]
    destination_name = models.CharField(max_length=300)
    destination_coordinates = models.JSONField()  # [lon, lat]

    departure_time = models.DateTimeField()
    load_weight_lb = models.FloatField()
    sampling_interval_miles = models.IntegerField()

    alternatives_count = models.IntegerField(default=0)
    limitation_note = models.TextField(null=True, blank=True)

    # Structured subdocuments stored natively in MongoDB
    routes = models.JSONField(default=list)
    recommendation = models.JSONField(default=dict)
    weather_metadata = models.JSONField(default=dict)

    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "journeys"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["-created_at"], name="idx_journey_created_at"),
            models.Index(fields=["departure_time"], name="idx_journey_departure"),
        ]

    def __str__(self):
        return f"{self.origin_name} -> {self.destination_name} ({self.created_at})"
