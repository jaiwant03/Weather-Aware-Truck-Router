export const RISK_LEVELS = {
  LOW: { label: 'Low', color: '#10b981', order: 1 },
  MODERATE: { label: 'Moderate', color: '#f59e0b', order: 2 },
  HIGH: { label: 'High', color: '#f97316', order: 3 },
  SEVERE: { label: 'Severe', color: '#ef4444', order: 4 },
  NO_TRAVEL: { label: 'No Travel', color: '#991b1b', order: 5 },
  UNKNOWN: { label: 'Unknown', color: '#64748b', order: 0 },
};

// Route 1: Blue, Route 2: Purple, Route 3: Orange
export const ROUTE_COLORS = ['#2563eb', '#8b5cf6', '#f97316'];

export function getRiskMeta(level) {
  return RISK_LEVELS[level] || RISK_LEVELS.UNKNOWN;
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatNumber(val, decimals = 1, unit = '') {
  if (val === null || val === undefined || Number.isNaN(Number(val))) {
    return 'Unavailable';
  }
  return `${Number(val).toFixed(decimals)}${unit ? ` ${unit}` : ''}`;
}

export function classifyCheckpointDetailed(windMph, rainInHr, snowInHr, loadWeightLb) {
  const classifyBaseWind = (w) => {
    if (w === null || w === undefined) return 'UNKNOWN';
    if (w >= 55) return 'NO_TRAVEL';
    if (w >= 45) return 'SEVERE';
    if (w >= 35) return 'HIGH';
    if (w >= 25) return 'MODERATE';
    return 'LOW';
  };

  const classifyLoadWind = (w) => {
    const base = classifyBaseWind(w);
    if (base === 'UNKNOWN') return 'UNKNOWN';
    if (w >= 55) return 'NO_TRAVEL';
    if (w >= 45 && w < 55 && loadWeightLb && loadWeightLb > 30000) return 'NO_TRAVEL';
    if (w >= 35 && w < 45 && loadWeightLb && loadWeightLb > 40000) return 'SEVERE';
    return base;
  };

  const classifyRain = (r) => {
    if (r === null || r === undefined) return 'UNKNOWN';
    if (r > 1.0) return 'NO_TRAVEL';
    if (r >= 0.5) return 'SEVERE';
    if (r >= 0.25) return 'HIGH';
    if (r >= 0.1) return 'MODERATE';
    return 'LOW';
  };

  const classifySnow = (s) => {
    if (s === null || s === undefined) return 'UNKNOWN';
    if (s > 3.0) return 'NO_TRAVEL';
    if (s >= 2.0) return 'SEVERE';
    if (s >= 1.0) return 'HIGH';
    if (s >= 0.5) return 'MODERATE';
    return 'LOW';
  };

  const baseWind = classifyBaseWind(windMph);
  const loadWind = classifyLoadWind(windMph);
  const rainRisk = classifyRain(rainInHr);
  const snowRisk = classifySnow(snowInHr);

  const baseKnown = [baseWind, rainRisk, snowRisk].filter((r) => r !== 'UNKNOWN');
  let baseWeatherRisk = 'UNKNOWN';
  if (baseKnown.length > 0) {
    const highestBase = baseKnown.reduce((acc, cur) =>
      getRiskMeta(cur).order > getRiskMeta(acc).order ? cur : acc
    );
    baseWeatherRisk =
      baseKnown.length < 3 && getRiskMeta(highestBase).order <= 1 ? 'UNKNOWN' : highestBase;
  }

  let overallRisk = baseWeatherRisk;
  if (loadWind !== 'UNKNOWN') {
    if (baseWeatherRisk === 'UNKNOWN') {
      overallRisk = getRiskMeta(loadWind).order > 1 ? loadWind : 'UNKNOWN';
    } else if (getRiskMeta(loadWind).order > getRiskMeta(baseWeatherRisk).order) {
      overallRisk = loadWind;
    }
  }

  const loadOverrideApplied =
    baseWind !== 'UNKNOWN' && getRiskMeta(loadWind).order > getRiskMeta(baseWind).order;

  let reason = `Classified ${overallRisk}.`;
  if (overallRisk === 'UNKNOWN') {
    reason = 'Incomplete or unavailable forecast data; cannot classify as safe.';
  } else if (loadOverrideApplied) {
    reason = `Load override escalated wind risk from ${baseWind} to ${loadWind} (wind ${Number(
      windMph
    ).toFixed(1)} mph, load ${Number(loadWeightLb).toLocaleString()} lb).`;
  } else {
    const drivers = [];
    if (loadWind === overallRisk && windMph != null) drivers.push(`wind ${Number(windMph).toFixed(1)} mph`);
    if (rainRisk === overallRisk && rainInHr != null) drivers.push(`rain ${Number(rainInHr).toFixed(2)} in/hr`);
    if (snowRisk === overallRisk && snowInHr != null) drivers.push(`snow ${Number(snowInHr).toFixed(2)} in/hr`);
    if (drivers.length) {
      reason = `Classified ${overallRisk} driven by ${drivers.join(', ')}.`;
    }
  }

  return {
    baseWeatherRisk,
    overallRisk,
    loadOverrideApplied,
    reason,
  };
}

export function classifyCheckpointClient(windMph, rainInHr, snowInHr, loadWeightLb) {
  return classifyCheckpointDetailed(windMph, rainInHr, snowInHr, loadWeightLb).overallRisk;
}

/**
 * Compute normalized weather intensity (0..1) from real measurements for Mapbox heatmap.
 * Supports mode: 'combined' | 'wind' | 'rain' | 'snow'.
 */
export function computeWeatherIntensity(windMph, rainInHr, snowInHr, mode = 'combined') {
  const wNorm = windMph != null ? Math.min(1, windMph / 55) : null;
  const rNorm = rainInHr != null ? Math.min(1, rainInHr / 1.0) : null;
  const sNorm = snowInHr != null ? Math.min(1, snowInHr / 3.0) : null;

  if (mode === 'wind') {
    if (wNorm === null) return 0;
    return wNorm > 0 ? Math.max(0.2, wNorm) : 0;
  }
  if (mode === 'rain') {
    if (rNorm === null || rNorm <= 0) return 0;
    return Math.max(0.25, rNorm);
  }
  if (mode === 'snow') {
    if (sNorm === null || sNorm <= 0) return 0;
    return Math.max(0.25, sNorm);
  }

  if (wNorm === null && rNorm === null && sNorm === null) {
    return 0;
  }
  return Math.max(0.18, wNorm || 0, rNorm || 0, sNorm || 0);
}

/**
 * Resolve checkpoint weather at a specific forecast hour offset (0..48) from referenceIso,
 * or return the checkpoint's arrival-matched weather when hourOffset === null.
 */
export function getCheckpointWeatherAtHour(checkpoint, referenceIso, hourOffset, loadWeightLb) {
  if (hourOffset === null || hourOffset === undefined) {
    const detailed = classifyCheckpointDetailed(
      checkpoint.weather?.wind_mph,
      checkpoint.weather?.rain_in_per_hr,
      checkpoint.weather?.snow_in_per_hr,
      loadWeightLb
    );
    return {
      ...(checkpoint.weather || {}),
      base_weather_risk: checkpoint.risk?.base_weather_risk || detailed.baseWeatherRisk,
      overall_risk: checkpoint.risk?.overall_risk || detailed.overallRisk,
      risk_reason: checkpoint.risk?.risk_reason || detailed.reason,
    };
  }

  const hourly = checkpoint.hourly_forecast || [];
  if (!hourly.length || !referenceIso) {
    return {
      available: false,
      wind_mph: null,
      rain_in_per_hr: null,
      snow_in_per_hr: null,
      base_weather_risk: 'UNKNOWN',
      overall_risk: 'UNKNOWN',
      risk_reason: 'Forecast unavailable for this time slice.',
    };
  }

  const targetMs = new Date(referenceIso).getTime() + hourOffset * 3600 * 1000;
  let best = null;
  let bestDiff = Infinity;
  for (const rec of hourly) {
    const recMs = new Date(rec.time).getTime();
    const diff = Math.abs(recMs - targetMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = rec;
    }
  }

  if (!best || bestDiff > 5400 * 1000) {
    return {
      available: false,
      forecast_time: null,
      wind_mph: null,
      rain_in_per_hr: null,
      snow_in_per_hr: null,
      base_weather_risk: 'UNKNOWN',
      overall_risk: 'UNKNOWN',
      risk_reason: 'Target forecast hour is outside the provider horizon.',
    };
  }

  const detailed = classifyCheckpointDetailed(
    best.wind_mph,
    best.rain_in_per_hr,
    best.snow_in_per_hr,
    loadWeightLb
  );

  return {
    available: best.wind_mph != null && best.rain_in_per_hr != null && best.snow_in_per_hr != null,
    forecast_time: best.time,
    wind_mph: best.wind_mph,
    wind_direction_deg: best.wind_direction_deg ?? null,
    rain_in_per_hr: best.rain_in_per_hr,
    snow_in_per_hr: best.snow_in_per_hr,
    temperature_f: best.temperature_f,
    base_weather_risk: detailed.baseWeatherRisk,
    overall_risk: detailed.overallRisk,
    risk_reason: detailed.reason,
  };
}
