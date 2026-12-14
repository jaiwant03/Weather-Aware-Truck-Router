import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import AppShell from '../components/Layout/AppShell';
import RouteComparison from '../components/RouteComparison/RouteComparison';
import RouteMap from '../components/RouteMap/RouteMap';
import ForecastSlider from '../components/ForecastSlider/ForecastSlider';
import JourneyDetailsPanel from '../components/JourneyDetailsPanel/JourneyDetailsPanel';
import { extractApiError, getJourney } from '../api/client';
import styles from './PlannerPage.module.css';

export default function JourneyDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const [journey, setJourney] = useState(location.state?.journey || null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [forecastHour, setForecastHour] = useState(null);
  const [weatherMode, setWeatherMode] = useState('combined');
  const [loading, setLoading] = useState(!location.state?.journey);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (journey && journey.id === id) {
      const recId = journey.recommendation?.recommended_route_id;
      setSelectedRouteId((prev) => prev || recId || journey.routes?.[0]?.route_id || null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    getJourney(id)
      .then((data) => {
        if (!active) return;
        setJourney(data);
        const recId = data.recommendation?.recommended_route_id;
        setSelectedRouteId(recId || data.routes?.[0]?.route_id || null);
      })
      .catch((err) => {
        if (active) setError(extractApiError(err, 'Unable to load journey details.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, journey]);

  const selectedRoute = useMemo(() => {
    if (!journey?.routes?.length) return null;
    return journey.routes.find((r) => r.route_id === selectedRouteId) || journey.routes[0];
  }, [journey, selectedRouteId]);

  const title = journey
    ? `${journey.origin_name} → ${journey.destination_name}`
    : 'Journey Details';

  return (
    <AppShell
      title={title}
      subtitle="Saved weather-aware route analysis, corridor heatmap, and checkpoint breakdown"
    >
      <div className={styles.stack}>
        <div>
          <Link
            to="/history"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontWeight: 600,
              color: 'var(--accent-primary)',
            }}
          >
            <ArrowLeft size={15} />
            <span>Back to Journey History</span>
          </Link>
        </div>

        {loading && (
          <div className={styles.loadingGrid}>
            <div className={`skeleton ${styles.skeletonMap}`} />
            <div className={`skeleton ${styles.skeletonCard}`} />
          </div>
        )}

        {error && (
          <div
            role="alert"
            style={{
              padding: '14px',
              borderRadius: '8px',
              background: 'var(--risk-severe-bg)',
              color: 'var(--risk-severe-text)',
            }}
          >
            {error}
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

            <RouteMap
              routes={journey.routes}
              recommendedRouteId={journey.recommendation?.recommended_route_id}
              selectedRouteId={selectedRoute?.route_id}
              onSelectRoute={setSelectedRouteId}
              referenceTime={journey.created_at}
              departureTime={journey.departure_time}
              loadWeightLb={journey.load_weight_lb}
              forecastHour={forecastHour}
              weatherMode={weatherMode}
            />

            <ForecastSlider
              route={selectedRoute}
              referenceTime={journey.created_at}
              departureTime={journey.departure_time}
              loadWeightLb={journey.load_weight_lb}
              forecastHour={forecastHour}
              onChangeHour={setForecastHour}
              weatherMode={weatherMode}
              onChangeWeatherMode={setWeatherMode}
            />

            <JourneyDetailsPanel
              journey={journey}
              selectedRoute={selectedRoute}
              forecastHour={forecastHour}
            />
          </>
        )}
      </div>
    </AppShell>
  );
}
