import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { ShieldAlert, CheckCircle2, Truck } from 'lucide-react';
import RiskBadge from '../RiskBadge/RiskBadge';
import { formatDateTime, formatNumber, getCheckpointWeatherAtHour } from '../../utils/risk';
import styles from './JourneyDetailsPanel.module.css';

export default function JourneyDetailsPanel({
  journey,
  selectedRoute,
  forecastHour,
}) {
  if (!journey || !selectedRoute) return null;

  const rec = journey.recommendation || {};
  const routes = journey.routes || [];
  const checkpoints = selectedRoute.checkpoints || [];

  const chartData = routes.map((r) => {
    const rs = r.risk_summary || {};
    return {
      name: r.label,
      Low: Number(rs.low_risk_miles || 0),
      Moderate: Number(rs.moderate_risk_miles || 0),
      High: Number(rs.high_risk_miles || 0),
      Severe: Number(rs.severe_risk_miles || 0),
      'No Travel': Number(rs.no_travel_miles || 0),
    };
  });

  return (
    <section className={styles.section} aria-label="Journey Details and Checkpoint Analysis">
      {/* Journey Summary & Recommendation */}
      <div className={styles.twoCol}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <Truck size={18} className={styles.accentIcon} />
            <h3>Journey Summary</h3>
          </div>
          <dl className={styles.metaGrid}>
            <div>
              <dt>Origin</dt>
              <dd>{journey.origin_name}</dd>
            </div>
            <div>
              <dt>Destination</dt>
              <dd>{journey.destination_name}</dd>
            </div>
            <div>
              <dt>Departure</dt>
              <dd>{formatDateTime(journey.departure_time)}</dd>
            </div>
            <div>
              <dt>Est. Arrival ({selectedRoute.label})</dt>
              <dd>{formatDateTime(selectedRoute.estimated_arrival_time)}</dd>
            </div>
            <div>
              <dt>Load Weight</dt>
              <dd className="mono">{Number(journey.load_weight_lb).toLocaleString()} lb</dd>
            </div>
            <div>
              <dt>Sampling Interval</dt>
              <dd className="mono">{journey.sampling_interval_miles} miles</dd>
            </div>
          </dl>
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}>
            {rec.safe_route_available ? (
              <CheckCircle2 size={18} className={styles.safeIcon} />
            ) : (
              <ShieldAlert size={18} className={styles.dangerIcon} />
            )}
            <h3>Recommendation &amp; Safety Rationale</h3>
            <span className={styles.confidencePill}>Confidence: {rec.confidence || 'LOW'}</span>
          </div>

          <p className={styles.explanation}>{rec.ranking_explanation}</p>

          {rec.reasons?.length > 0 && (
            <ul className={styles.reasonList}>
              {rec.reasons.map((reason, i) => (
                <li key={i}>{reason}</li>
              ))}
            </ul>
          )}

          {rec.safety_warnings?.length > 0 && (
            <div className={styles.warningsBox} role="alert">
              <strong>Safety Warnings</strong>
              <ul>
                {rec.safety_warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Risk Distribution Chart */}
      <div className={styles.card}>
        <h3 className={styles.chartTitle}>Risk-Mile Distribution Across Route Alternatives</h3>
        <div className={styles.chartWrap}>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis unit=" mi" tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Low" stackId="a" fill="#10b981" />
              <Bar dataKey="Moderate" stackId="a" fill="#f59e0b" />
              <Bar dataKey="High" stackId="a" fill="#f97316" />
              <Bar dataKey="Severe" stackId="a" fill="#ef4444" />
              <Bar dataKey="No Travel" stackId="a" fill="#991b1b" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Checkpoint Analysis Table */}
      <div className={styles.card}>
        <div className={styles.tableHeader}>
          <h3>Checkpoint Weather &amp; Risk Analysis ({selectedRoute.label})</h3>
          <span className={styles.tableHint}>
            {forecastHour === null || forecastHour === undefined
              ? 'Matched to checkpoint ETA'
              : `Forecast slice: +${forecastHour}h`}
          </span>
        </div>

        <div className={styles.tableScroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>#</th>
                <th>Type</th>
                <th>Distance</th>
                <th>ETA</th>
                <th>Wind</th>
                <th>Rain</th>
                <th>Snow</th>
                <th>Overall Risk</th>
              </tr>
            </thead>
            <tbody>
              {checkpoints.map((cp) => {
                const w = getCheckpointWeatherAtHour(
                  cp,
                  journey.departure_time,
                  forecastHour,
                  journey.load_weight_lb
                );
                return (
                  <tr key={cp.index}>
                    <td className="mono">{cp.index + 1}</td>
                    <td>{cp.checkpoint_type}</td>
                    <td className="mono">{Number(cp.distance_from_origin_miles).toFixed(1)} mi</td>
                    <td>{formatDateTime(cp.estimated_arrival_time)}</td>
                    <td className="mono">{formatNumber(w.wind_mph, 1, 'mph')}</td>
                    <td className="mono">{formatNumber(w.rain_in_per_hr, 2, 'in/hr')}</td>
                    <td className="mono">{formatNumber(w.snow_in_per_hr, 2, 'in/hr')}</td>
                    <td>
                      <RiskBadge level={w.overall_risk} size="sm" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
