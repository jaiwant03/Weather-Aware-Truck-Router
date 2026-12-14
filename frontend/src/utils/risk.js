export const RISK_LEVELS = {
  LOW: { label: 'Low', color: '#10b981', order: 1 },
  MODERATE: { label: 'Moderate', color: '#f59e0b', order: 2 },
  HIGH: { label: 'High', color: '#f97316', order: 3 },
  SEVERE: { label: 'Severe', color: '#ef4444', order: 4 },
  NO_TRAVEL: { label: 'No Travel', color: '#991b1b', order: 5 },
  UNKNOWN: { label: 'Unavailable', color: '#64748b', order: 0 },
};

export const ROUTE_COLORS = ['#2563eb', '#8b5cf6', '#0d9488'];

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

/**
 * Evaluate checkpoint risk client-side for interactive 0-48h slider previews
 * using the exact Spotter AI assessment thresholds.
 */
export function classifyCheckpointClient(windMph, rainInHr, snowInHr, loadWeightLb) {
  const classifyWind = (w) => {
    if (w === null || w === undefined) return 'UNKNOWN';
    if (w >= 55) return 'NO_TRAVEL';
    if (w >= 45 && w < 55) {
      return loadWeightLb && loadWeightLb > 30000 ? 'NO_TRAVEL' : 'SEVERE';
    }
    if (w >= 35 && w < 45) {
      return loadWeightLb && loadWeightLb > 40000 ? 'SEVERE' : 'HIGH';
    }
    if (w >= 25 && w < 35) return 'MODERATE';
    return 'LOW';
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

  const risks = [classifyWind(windMph), classifyRain(rainInHr), classifySnow(snowInHr)];
  const known = risks.filter((r) => r !== 'UNKNOWN');
  if (known.length === 0) return 'UNKNOWN';
  const highest = known.reduce((acc, cur) =>
    getRiskMeta(cur).order > getRiskMeta(acc).order ? cur : acc
  );
  if (known.length < 3 && getRiskMeta(highest).order <= 1) {
    return 'UNKNOWN';
  }
  return highest;
}

/**
 * Compute normalized weather intensity (0..1) from real measurements for Mapbox heatmap.
 */
export function computeWeatherIntensity(windMph, rainInHr, snowInHr) {
  if (windMph == null && rainInHr == null && snowInHr == null) {
    return 0;
  }
  const wNorm = windMph != null ? Math.min(1, windMph / 55) : 0;
  const rNorm = rainInHr != null ? Math.min(1, rainInHr / 1.0) : 0;
  const sNorm = snowInHr != null ? Math.min(1, snowInHr / 3.0) : 0;
  // Minimum 0.18 floor when valid measurements exist so calm/low conditions remain visible on the heatmap
  return Math.max(0.18, wNorm, rNorm, sNorm);
}

/**
 * Resolve checkpoint weather at a specific forecast hour offset (0..48) from departure,
 * or return the checkpoint's arrival-matched weather when hourOffset === null.
 */
export function getCheckpointWeatherAtHour(checkpoint, departureIso, hourOffset, loadWeightLb) {
  if (hourOffset === null || hourOffset === undefined) {
    return {
      ...(checkpoint.weather || {}),
      overall_risk: checkpoint.risk?.overall_risk || 'UNKNOWN',
    };
  }

  const hourly = checkpoint.hourly_forecast || [];
  if (!hourly.length || !departureIso) {
    return {
      available: false,
      wind_mph: null,
      rain_in_per_hr: null,
      snow_in_per_hr: null,
      overall_risk: 'UNKNOWN',
    };
  }

  const targetMs = new Date(departureIso).getTime() + hourOffset * 3600 * 1000;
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
      overall_risk: 'UNKNOWN',
    };
  }

  const risk = classifyCheckpointClient(
    best.wind_mph,
    best.rain_in_per_hr,
    best.snow_in_per_hr,
    loadWeightLb
  );

  return {
    available: best.wind_mph != null && best.rain_in_per_hr != null && best.snow_in_per_hr != null,
    forecast_time: best.time,
    wind_mph: best.wind_mph,
    rain_in_per_hr: best.rain_in_per_hr,
    snow_in_per_hr: best.snow_in_per_hr,
    temperature_f: best.temperature_f,
    overall_risk: risk,
  };
}
