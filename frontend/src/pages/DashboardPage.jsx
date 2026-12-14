import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ShieldCheck,
  Route as RouteIcon,
  AlertTriangle,
  CloudSun,
  Compass,
  Plus,
} from 'lucide-react';
import AppShell from '../components/Layout/AppShell';
import PlannerForm from '../components/PlannerForm/PlannerForm';
import { useAuth } from '../context/AuthContext';
import { extractApiError, generateRoutes, listJourneys } from '../api/client';
import { formatDateTime } from '../utils/risk';
import styles from './DashboardPage.module.css';

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [recentJourneys, setRecentJourneys] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState(null);

  const [planning, setPlanning] = useState(false);
  const [planError, setPlanError] = useState(null);

  useEffect(() => {
    let active = true;
    listJourneys(12)
      .then((data) => {
        if (active) setRecentJourneys(data);
      })
      .catch((err) => {
        if (active) setListError(extractApiError(err, 'Unable to load recent journeys.'));
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleQuickPlan = async (payload) => {
    setPlanning(true);
    setPlanError(null);
    try {
      const journey = await generateRoutes(payload);
      navigate(`/journeys/${journey.id}`, { state: { journey } });
    } catch (err) {
      setPlanError(extractApiError(err, 'Route generation failed.'));
    } finally {
      setPlanning(false);
    }
  };

  const totalCount = recentJourneys.length;
  const safeCount = recentJourneys.filter((j) => j.safe_route_available).length;
  const blockedCount = recentJourneys.filter((j) => !j.safe_route_available).length;
  const latest = recentJourneys[0] || null;
  const safeRate = totalCount > 0 ? Math.round((safeCount / totalCount) * 100) : 0;

  return (
    <AppShell
      title="Overview"
      subtitle="HaulWise Fleet Weather Intelligence · Every Mile. Smarter. Safer."
    >
      <div className={styles.stack}>
        {/* Welcome Hero + Varied Metrics Composition */}
        <section className={styles.topBand} aria-label="Dashboard Summary">
          <div className={styles.welcomeHero}>
            <div className={styles.welcomeTop}>
              <span className={styles.greetPill}>
                {user ? `Welcome, ${user.full_name}` : 'Fleet Dispatch Console'}
              </span>
              <h2>Good day! Ready for a safer journey?</h2>
              <p>Monitor your journeys, compare weather risks and plan smarter routes.</p>
            </div>

            {latest ? (
              <Link to={`/journeys/${latest.id}`} className={styles.latestSpotlight}>
                <div>
                  <span className={styles.spotlightLabel}>Latest Corridor</span>
                  <strong>
                    {latest.origin_name} → {latest.destination_name}
                  </strong>
                  <small>
                    {latest.primary_distance_miles ? `${latest.primary_distance_miles} mi` : '—'} ·{' '}
                    {latest.primary_duration_display || '—'} ·{' '}
                    {latest.safe_route_available ? 'Safe Route Cleared' : 'No-Travel Alert'}
                  </small>
                </div>
                <ArrowRight size={18} />
              </Link>
            ) : (
              <Link to="/planner" className={styles.latestSpotlight}>
                <div>
                  <span className={styles.spotlightLabel}>Get Started</span>
                  <strong>Run your first weather-aware corridor check</strong>
                  <small>Compare up to 3 driving routes against 48h Open-Meteo forecasts</small>
                </div>
                <ArrowRight size={18} />
              </Link>
            )}
          </div>

          <div className={styles.metricsColumn}>
            <div className={styles.metricStrip}>
              <div className={styles.metricItem}>
                <div className={`${styles.metricIcon} ${styles.iconTeal}`}>
                  <RouteIcon size={18} />
                </div>
                <div>
                  <span>Recent Analyses</span>
                  <strong className="mono">{totalCount}</strong>
                </div>
              </div>

              <div className={styles.metricItem}>
                <div className={`${styles.metricIcon} ${styles.iconGreen}`}>
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <span>Safe Routes</span>
                  <strong className="mono">{safeCount}</strong>
                </div>
              </div>

              <div className={styles.metricItem}>
                <div className={`${styles.metricIcon} ${styles.iconRed}`}>
                  <AlertTriangle size={18} />
                </div>
                <div>
                  <span>No Travel Alerts</span>
                  <strong className="mono">{blockedCount}</strong>
                </div>
              </div>

              <div className={styles.metricItem}>
                <div className={`${styles.metricIcon} ${styles.iconLime}`}>
                  <Compass size={18} />
                </div>
                <div>
                  <span>Clearance Rate</span>
                  <strong className="mono">{totalCount > 0 ? `${safeRate}%` : '—'}</strong>
                </div>
              </div>
            </div>

            <Link to="/weather" className={styles.weatherPreviewCard}>
              <div className={styles.weatherPreviewHead}>
                <CloudSun size={20} className={styles.weatherIcon} />
                <div>
                  <strong>48-Hour Weather Intelligence</strong>
                  <span>Inspect Wind, Rain &amp; Snow corridor heatmaps</span>
                </div>
                <ArrowRight size={16} className={styles.weatherArrow} />
              </div>
            </Link>
          </div>
        </section>

        {/* Quick Journey Planner */}
        <section className={styles.plannerSection}>
          <div className={styles.sectionHeader}>
            <div>
              <h3>Plan a Weather-Aware Journey</h3>
              <p>
                Evaluates up to 3 real Mapbox driving corridors with load-dependent wind &amp;
                precipitation rules.
              </p>
            </div>
            <Link to="/planner" className={styles.linkAction}>
              <span>Full Split-Screen Planner</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <PlannerForm
            onSubmit={handleQuickPlan}
            loading={planning}
            apiError={planError}
            compact
          />
        </section>

        {/* Recent Route Analyses */}
        <section className={styles.historySection}>
          <div className={styles.sectionHeader}>
            <h3>Recent Route Analyses</h3>
            <Link to="/history" className={styles.linkAction}>
              <span>View All History</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          {loadingList ? (
            <div className={styles.skeletonList}>
              <div className={`skeleton ${styles.skeletonRow}`} />
              <div className={`skeleton ${styles.skeletonRow}`} />
            </div>
          ) : listError ? (
            <div className={styles.errorBox}>{listError}</div>
          ) : recentJourneys.length === 0 ? (
            <div className={styles.emptyState}>
              <Compass size={28} className={styles.emptyIcon} />
              <h4>No saved journeys yet</h4>
              <p>
                Plan your first trip above to see distance-weighted risk breakdowns, checkpoint
                ETAs, and recommended routes.
              </p>
              <Link to="/planner" className={styles.emptyBtn}>
                <Plus size={15} />
                <span>Plan First Journey</span>
              </Link>
            </div>
          ) : (
            <div className={styles.recentList}>
              {recentJourneys.slice(0, 6).map((j) => (
                <Link key={j.id} to={`/journeys/${j.id}`} className={styles.recentItem}>
                  <div className={styles.recentMain}>
                    <div className={styles.recentRoute}>
                      {j.origin_name} → {j.destination_name}
                    </div>
                    <div className={styles.recentMeta}>
                      Departs {formatDateTime(j.departure_time)} ·{' '}
                      {Number(j.load_weight_lb).toLocaleString()} lb ·{' '}
                      {j.sampling_interval_miles} mi interval
                    </div>
                  </div>
                  <div className={styles.recentRight}>
                    <span
                      className={`${styles.statusTag} ${
                        j.safe_route_available ? styles.tagSafe : styles.tagDanger
                      }`}
                    >
                      {j.safe_route_available ? 'Safe Route Ready' : 'No-Travel Risk'}
                    </span>
                    <ArrowRight size={15} className={styles.arrow} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
