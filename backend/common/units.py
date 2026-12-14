"""
Standard unit conversion helpers required by the Spotter AI assessment.
"""

KMH_TO_MPH = 0.621371
MS_TO_MPH = 2.236936
MM_PER_INCH = 25.4
CM_PER_INCH = 2.54
KG_TO_LB = 2.20462262
METERS_PER_MILE = 1609.344


def kmh_to_mph(kmh: float) -> float:
    return float(kmh) * KMH_TO_MPH


def ms_to_mph(ms: float) -> float:
    return float(ms) * MS_TO_MPH


def mm_to_inches(mm: float) -> float:
    return float(mm) / MM_PER_INCH


def cm_to_inches(cm: float) -> float:
    return float(cm) / CM_PER_INCH


def kg_to_lb(kg: float) -> float:
    return float(kg) * KG_TO_LB


def meters_to_miles(meters: float) -> float:
    return float(meters) / METERS_PER_MILE
