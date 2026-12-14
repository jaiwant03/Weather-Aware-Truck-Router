import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Route as RouteIcon, AlertTriangle } from 'lucide-react';
import AppShell from '../components/Layout/AppShell';
import PlannerForm from '../components/PlannerForm/PlannerForm';
import { extractApiError, generateRoutes, listJourneys } from '../api/client';
import { formatDateTime } from '../utils/risk';
import styles from './DashboardPage.module.css';

export default function DashboardPage() {
  const navigate = useNavigate();
  const [recentJourneys, setRecentJourneys] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState(null);

  const [planning, setPlanning] = useState(false);
  const [planError, setPlanError] = useState(null);

  useEffect(() => {
    let active = true;
    listJourneys(8)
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

  const safeCount = recentJourneys.filter((j) => j.safe_route_available).length;
  const blockedCount = recentJourneys.filter((j) => !j.safe_route_available).length;

  return (
    <AppShell
      title="Transportation Weather Intelligence"
      subtitle="Safety-first commercial truck route planning powered by Mapbox Directions & Open-Meteo"
    >
      <div className={styles.stack}>
        <section className={styles.kpiGrid} aria-label="Overview Metrics">
          <div className={styles.kpiCard}>
            <div className={styles.kpiIconWrap}>
              <RouteIcon size={18} />
            </div>
            <div>
              <div className={styles.kpiLabel}>Recent Analyses</div>
              <div className={`${styles.kpiVal} mono`}>{recentJourneys.length}</div>
            </div>
          </div>

          <div className={styles.kpiCard}>
            <div className={`${styles.kpiIconWrap} ${styles.kpiSafe}`}>
              <ShieldCheck size={18} />
            </div>
            <div>
              <div className={styles.kpiLabel}>Safe Routes Cleared</div>
              <div className={`${styles.kpiVal} mono`}>{safeCount}</div>
            </div>
          </div>

          <div className={styles.kpiCard}>
            <div className={`${styles.kpiIconWrap} ${styles.kpiWarn}`}>
              <AlertTriangle size={18} />
            </div>
            <div>
              <div className={styles.kpiLabel}>No-Travel Alerts</div>
              <div className={`${styles.kpiVal} mono`}>{blockedCount}</div>
            </div>
          </div>
        </section>

        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h2 className={styles.cardTitle}>Plan a Weather-Aware Journey</h2>
              <p className={styles.cardSub}>
                Evaluates up to 3 driving alternatives with load-dependent wind &amp; precipitation rules.
              </p>
            </div>
          </div>
          <PlannerForm
            onSubmit={handleQuickPlan}
            loading={planning}
            apiError={planError}
            compact
          />
        </section>

        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Recent Route Analyses</h2>
            <Link to="/history" className={styles.viewAll}>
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
              No saved journeys yet. Submit the form above to run your first weather-aware route analysis.
            </div>
          ) : (
            <div className={styles.recentList}>
              {recentJourneys.map((j) => (
                <Link key={j.id} to={`/journeys/${j.id}`} className={styles.recentItem}>
                  <div className={styles.recentMain}>
                    <div className={styles.recentRoute}>
                      {j.origin_name} → {j.destination_name}
                    </div>
                    <div className={styles.recentMeta}>
                      Departs {formatDateTime(j.departure_time)} ·{' '}
                      {Number(j.load_weight_lb).toLocaleString()} lb · {j.sampling_interval_miles} mi interval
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
