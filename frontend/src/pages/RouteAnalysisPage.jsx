import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Plus } from 'lucide-react';
import AppShell from '../components/Layout/AppShell';
import RouteComparison from '../components/RouteComparison/RouteComparison';
import JourneyDetailsPanel from '../components/JourneyDetailsPanel/JourneyDetailsPanel';
import { extractApiError, getJourney, listJourneys } from '../api/client';
import styles from './PlannerPage.module.css';

export default function RouteAnalysisPage() {
  const [journeysList, setJourneysList] = useState([]);
  const [journey, setJourney] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    listJourneys(10)
      .then(async (items) => {
        if (!active) return;
        setJourneysList(items);
        if (items.length > 0) {
          const detail = await getJourney(items[0].id);
          if (!active) return;
          setJourney(detail);
          setSelectedRouteId(
            detail.recommendation?.recommended_route_id || detail.routes?.[0]?.route_id || null
          );
        }
      })
      .catch((err) => {
        if (active) setError(extractApiError(err, 'Unable to load route analysis.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSwitchJourney = async (id) => {
    setLoading(true);
    setError(null);
    try {
      const detail = await getJourney(id);
      setJourney(detail);
      setSelectedRouteId(
        detail.recommendation?.recommended_route_id || detail.routes?.[0]?.route_id || null
      );
    } catch (err) {
      setError(extractApiError(err, 'Unable to load selected journey.'));
    } finally {
      setLoading(false);
    }
  };

  const selectedRoute = useMemo(() => {
    if (!journey?.routes?.length) return null;
    return journey.routes.find((r) => r.route_id === selectedRouteId) || journey.routes[0];
  }, [journey, selectedRouteId]);

  return (
    <AppShell
      title="Route Analysis"
      subtitle="Compare distance-weighted risk exposure, safety rationale, and checkpoint metrics"
    >
      <div className={styles.stack}>
        {journeysList.length > 1 && (
          <div className={styles.card}>
            <label htmlFor="analysis-journey-select" style={{ fontWeight: 700, marginRight: '10px' }}>
              Active Journey:
            </label>
            <select
              id="analysis-journey-select"
              value={journey?.id || ''}
              onChange={(e) => handleSwitchJourney(e.target.value)}
              style={{
                padding: '8px 12px',
                borderRadius: '10px',
                border: '1px solid var(--border-medium)',
                background: 'var(--bg-app)',
              }}
            >
              {journeysList.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.origin_name} → {j.destination_name}
                </option>
              ))}
            </select>
          </div>
        )}

        {loading && (
          <div className={styles.loadingGrid}>
            <div className={`skeleton ${styles.skeletonCard}`} />
            <div className={`skeleton ${styles.skeletonCard}`} />
          </div>
        )}

        {error && (
          <div
            role="alert"
            style={{
              padding: '14px',
              borderRadius: '10px',
              background: 'var(--risk-severe-bg)',
              color: 'var(--risk-severe-text)',
            }}
          >
            {error}
          </div>
        )}

        {!loading && !error && !journey && (
          <div className={styles.mapEmptyState}>
            <BarChart3 size={30} className={styles.emptyIcon} />
            <h3>No Route Analysis Available</h3>
            <p>Generate a route in the Route Planner to compare alternatives and risk mileage.</p>
            <Link
              to="/planner"
              style={{
                marginTop: '6px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 18px',
                borderRadius: '9999px',
                background: 'var(--accent-primary)',
                color: '#FAFBF8',
                fontWeight: 600,
              }}
            >
              <Plus size={15} />
              <span>Open Route Planner</span>
            </Link>
          </div>
        )}

        {!loading && !error && journey && (
          <>
            <RouteComparison
              routes={journey.routes}
              recommendation={journey.recommendation}
              selectedRouteId={selectedRoute?.route_id}
              onSelectRoute={setSelectedRouteId}
              limitationNote={journey.limitation_note}
            />
            <JourneyDetailsPanel journey={journey} selectedRoute={selectedRoute} forecastHour={null} />
          </>
        )}
      </div>
    </AppShell>
  );
}
