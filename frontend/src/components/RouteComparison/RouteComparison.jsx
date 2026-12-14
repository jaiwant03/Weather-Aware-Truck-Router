import React from 'react';
import { Award, Ban, CheckCircle2, Info } from 'lucide-react';
import RiskBadge from '../RiskBadge/RiskBadge';
import { formatDateTime, ROUTE_COLORS } from '../../utils/risk';
import styles from './RouteComparison.module.css';

export default function RouteComparison({
  routes = [],
  recommendation = {},
  selectedRouteId,
  onSelectRoute,
  limitationNote,
}) {
  const recommendedId = recommendation?.recommended_route_id;
  const safeAvailable = recommendation?.safe_route_available;

  if (!routes.length) {
    return null;
  }

  return (
    <section className={styles.section} aria-label="Route Comparison">
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Route Alternatives Comparison</h2>
          <p className={styles.subtitle}>
            Ranked by Spotter AI safety priority: No-Travel exclusion, fewest Severe miles,
            fewest High miles, lowest average risk, then shortest travel time.
          </p>
        </div>
        {!safeAvailable && (
          <div className={styles.noSafeBanner} role="alert">
            <Ban size={16} />
            <span>No route is currently safe to recommend (NO_TRAVEL exposure on all routes)</span>
          </div>
        )}
      </div>

      {limitationNote && (
        <div className={styles.limitationNote}>
          <Info size={15} />
          <span>{limitationNote}</span>
        </div>
      )}

      <div className={styles.cardsGrid}>
        {routes.map((route, idx) => {
          const rs = route.risk_summary || {};
          const isRecommended = recommendedId && route.route_id === recommendedId;
          const hasNoTravel = Number(rs.no_travel_miles || 0) > 0;
          const isSelected = selectedRouteId === route.route_id;
          const routeColor = ROUTE_COLORS[idx % ROUTE_COLORS.length];

          return (
            <div
              key={route.route_id}
              className={`${styles.card} ${isSelected ? styles.cardSelected : ''} ${
                isRecommended ? styles.cardRecommended : ''
              }`}
              onClick={() => onSelectRoute(route.route_id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectRoute(route.route_id);
                }
              }}
              aria-pressed={isSelected}
            >
              <div className={styles.cardTop}>
                <div className={styles.routeTitleRow}>
                  <span
                    className={styles.colorSwatch}
                    style={{ backgroundColor: routeColor }}
                    aria-hidden="true"
                  />
                  <span className={styles.routeName}>{route.label}</span>
                </div>

                {isRecommended ? (
                  <span className={styles.recPill}>
                    <Award size={13} />
                    Recommended
                  </span>
                ) : hasNoTravel ? (
                  <span className={styles.blockedPill}>
                    <Ban size={13} />
                    No Travel
                  </span>
                ) : (
                  <span className={styles.altPill}>
                    <CheckCircle2 size={13} />
                    Alternative
                  </span>
                )}
              </div>

              <div className={styles.primaryMetrics}>
                <div>
                  <div className={styles.metricLabel}>Distance</div>
                  <div className={`${styles.metricVal} mono`}>
                    {Number(route.distance_miles).toFixed(1)} mi
                  </div>
                </div>
                <div>
                  <div className={styles.metricLabel}>Duration</div>
                  <div className={`${styles.metricVal} mono`}>{route.duration_display}</div>
                </div>
                <div>
                  <div className={styles.metricLabel}>Est. Arrival</div>
                  <div className={styles.metricValSmall}>
                    {formatDateTime(route.estimated_arrival_time)}
                  </div>
                </div>
              </div>

              <div className={styles.riskBreakdown}>
                <div className={styles.riskCell}>
                  <span>No Travel</span>
                  <strong className="mono">{Number(rs.no_travel_miles || 0).toFixed(1)} mi</strong>
                </div>
                <div className={styles.riskCell}>
                  <span>Severe</span>
                  <strong className="mono">{Number(rs.severe_risk_miles || 0).toFixed(1)} mi</strong>
                </div>
                <div className={styles.riskCell}>
                  <span>High</span>
                  <strong className="mono">{Number(rs.high_risk_miles || 0).toFixed(1)} mi</strong>
                </div>
                <div className={styles.riskCell}>
                  <span>Moderate</span>
                  <strong className="mono">{Number(rs.moderate_risk_miles || 0).toFixed(1)} mi</strong>
                </div>
                <div className={styles.riskCell}>
                  <span>Low</span>
                  <strong className="mono">{Number(rs.low_risk_miles || 0).toFixed(1)} mi</strong>
                </div>
                <div className={styles.riskCell}>
                  <span>Avg Risk</span>
                  <strong className="mono">
                    {rs.average_risk !== null && rs.average_risk !== undefined
                      ? Number(rs.average_risk).toFixed(2)
                      : 'N/A'}
                  </strong>
                </div>
              </div>

              {Number(rs.unassessed_miles || 0) > 0 && (
                <div className={styles.unassessedNote}>
                  Unassessed miles (missing forecast):{' '}
                  <strong className="mono">{Number(rs.unassessed_miles).toFixed(1)} mi</strong>
                </div>
              )}

              <div className={styles.cardFooter}>
                <RiskBadge level={rs.max_risk} size="sm" />
                <span className={styles.weatherSummary}>{route.weather_summary}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
