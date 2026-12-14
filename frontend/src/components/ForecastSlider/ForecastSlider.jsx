import React from 'react';
import { Clock, Wind, CloudRain, Snowflake, RotateCcw } from 'lucide-react';
import RiskBadge from '../RiskBadge/RiskBadge';
import {
  formatDateTime,
  formatNumber,
  getCheckpointWeatherAtHour,
  getRiskMeta,
} from '../../utils/risk';
import styles from './ForecastSlider.module.css';

const WEATHER_MODES = [
  { id: 'combined', label: 'Combined Risk' },
  { id: 'wind', label: 'Wind' },
  { id: 'rain', label: 'Rain' },
  { id: 'snow', label: 'Snow' },
];

export default function ForecastSlider({
  route,
  referenceTime,
  departureTime,
  loadWeightLb,
  forecastHour,
  onChangeHour,
  weatherMode = 'combined',
  onChangeWeatherMode,
}) {
  if (!route) return null;

  const refIso = referenceTime || departureTime;
  const checkpoints = route.checkpoints || [];
  const isArrivalMode = forecastHour === null || forecastHour === undefined;
  const sliderVal = isArrivalMode ? 0 : forecastHour;

  const targetTimeIso = isArrivalMode
    ? null
    : new Date(new Date(refIso).getTime() + sliderVal * 3600 * 1000).toISOString();

  let maxWind = null;
  let maxRain = null;
  let maxSnow = null;
  let worstRisk = 'UNKNOWN';
  let availableCount = 0;

  for (const cp of checkpoints) {
    const w = getCheckpointWeatherAtHour(
      cp,
      refIso,
      isArrivalMode ? null : sliderVal,
      loadWeightLb
    );
    if (w.wind_mph != null) {
      maxWind = maxWind === null ? w.wind_mph : Math.max(maxWind, w.wind_mph);
    }
    if (w.rain_in_per_hr != null) {
      maxRain = maxRain === null ? w.rain_in_per_hr : Math.max(maxRain, w.rain_in_per_hr);
    }
    if (w.snow_in_per_hr != null) {
      maxSnow = maxSnow === null ? w.snow_in_per_hr : Math.max(maxSnow, w.snow_in_per_hr);
    }
    if (w.available) availableCount += 1;
    if (getRiskMeta(w.overall_risk).order > getRiskMeta(worstRisk).order) {
      worstRisk = w.overall_risk;
    }
  }

  return (
    <section className={styles.panel} aria-label="48-Hour Weather Forecast Slider">
      <div className={styles.topRow}>
        <div>
          <h3 className={styles.title}>0–48 Hour Corridor Weather Heatmap &amp; Forecast</h3>
          <p className={styles.subtitle}>
            {isArrivalMode
              ? 'Journey Risk Mode: showing forecasts matched to each checkpoint’s individual ETA.'
              : `Heatmap Slice (+${sliderVal}h from reference ${formatDateTime(refIso)}): ${formatDateTime(
                  targetTimeIso
                )}`}
          </p>
        </div>

        <div className={styles.modeControls}>
          <RiskBadge level={worstRisk} />
          {!isArrivalMode && (
            <button
              type="button"
              className={styles.resetBtn}
              onClick={() => onChangeHour(null)}
            >
              <RotateCcw size={13} />
              <span>Reset to ETA Mode</span>
            </button>
          )}
        </div>
      </div>

      {onChangeWeatherMode && (
        <div className={styles.layerModeRow} role="group" aria-label="Weather visualization metric">
          <span className={styles.layerModeLabel}>Heatmap Metric:</span>
          {WEATHER_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`${styles.layerModeBtn} ${
                weatherMode === m.id ? styles.layerModeBtnActive : ''
              }`}
              onClick={() => onChangeWeatherMode(m.id)}
              aria-pressed={weatherMode === m.id}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}

      <div className={styles.sliderWrap}>
        <label className="sr-only" htmlFor="forecast-hour-slider">
          Forecast hour offset (0 to 48 hours)
        </label>
        <input
          id="forecast-hour-slider"
          type="range"
          min="0"
          max="48"
          step="1"
          value={sliderVal}
          onChange={(e) => onChangeHour(Number(e.target.value))}
          className={styles.slider}
        />
        <div className={styles.ticks}>
          <span>0h</span>
          <span>12h</span>
          <span>24h</span>
          <span>36h</span>
          <span>48h</span>
        </div>
      </div>

      <div className={styles.metricsRow}>
        <div className={styles.metricBox}>
          <Clock size={15} className={styles.icon} />
          <div>
            <div className={styles.metricLabel}>Forecast Slice</div>
            <div className={styles.metricValue}>
              {isArrivalMode ? 'Checkpoint ETA' : `+${sliderVal}h (${formatDateTime(targetTimeIso)})`}
            </div>
          </div>
        </div>
        <div className={styles.metricBox}>
          <Wind size={15} className={styles.icon} />
          <div>
            <div className={styles.metricLabel}>Peak Wind</div>
            <div className={`${styles.metricValue} mono`}>
              {formatNumber(maxWind, 1, 'mph')}
            </div>
          </div>
        </div>
        <div className={styles.metricBox}>
          <CloudRain size={15} className={styles.icon} />
          <div>
            <div className={styles.metricLabel}>Peak Rain</div>
            <div className={`${styles.metricValue} mono`}>
              {formatNumber(maxRain, 2, 'in/hr')}
            </div>
          </div>
        </div>
        <div className={styles.metricBox}>
          <Snowflake size={15} className={styles.icon} />
          <div>
            <div className={styles.metricLabel}>Peak Snow</div>
            <div className={`${styles.metricValue} mono`}>
              {formatNumber(maxSnow, 2, 'in/hr')}
            </div>
          </div>
        </div>
      </div>

      <div className={styles.coverageNote}>
        Data coverage at this slice: <strong>{availableCount}</strong> of{' '}
        <strong>{checkpoints.length}</strong> checkpoints have valid Open-Meteo measurements. Moving
        the slider updates the map heatmap only; the saved journey recommendation remains anchored to
        checkpoint arrival times.
      </div>
    </section>
  );
}
