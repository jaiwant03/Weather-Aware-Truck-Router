import React, { useMemo, useState } from 'react';
import { Compass } from 'lucide-react';
import AppShell from '../components/Layout/AppShell';
import PlannerForm from '../components/PlannerForm/PlannerForm';
import RouteComparison from '../components/RouteComparison/RouteComparison';
import RouteMap from '../components/RouteMap/RouteMap';
import ForecastSlider from '../components/ForecastSlider/ForecastSlider';
import JourneyDetailsPanel from '../components/JourneyDetailsPanel/JourneyDetailsPanel';
import { extractApiError, generateRoutes } from '../api/client';
import styles from './PlannerPage.module.css';

export default function PlannerPage() {
  const [journey, setJourney] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [forecastHour, setForecastHour] = useState(null);
  const [weatherMode, setWeatherMode] = useState('combined');
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState(null);

  const handleGenerate = async (payload) => {
    setLoading(true);
    setApiError(null);
    setForecastHour(null);
    try {
      const data = await generateRoutes(payload);
      setJourney(data);
      const recId = data.recommendation?.recommended_route_id;
      setSelectedRouteId(recId || data.routes?.[0]?.route_id || null);
    } catch (err) {
      setApiError(extractApiError(err, 'Unable to generate weather-aware routes.'));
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
      title="Route Planner"
      subtitle="Compare up to three driving corridors against real-time weather & load safety rules"
    >
      <div className={styles.stack}>
        {/* Split Desktop Workspace: Inputs Left, Interactive Map Right */}
        <div className={styles.splitWorkspace}>
          <section className={styles.formCard} aria-label="Journey Parameters">
            <h2 className={styles.panelTitle}>Journey Parameters</h2>
            <p className={styles.panelSub}>
              Enter origin, destination, departure schedule, and freight weight.
            </p>
            <PlannerForm onSubmit={handleGenerate} loading={loading} apiError={apiError} />
          </section>

          <section className={styles.mapPanel} aria-label="Route Map Workspace">
            {loading ? (
              <div className={`skeleton ${styles.skeletonMap}`} aria-label="Loading route analysis" />
            ) : journey ? (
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
            ) : (
              <div className={styles.mapEmptyState}>
                <Compass size={32} className={styles.emptyIcon} />
                <h3>Interactive Corridor Map</h3>
                <p>
                  Submit your journey parameters to render up to three Mapbox driving routes,
                  checkpoint weather markers, and the live 0–48h weather heatmap.
                </p>
              </div>
            )}
          </section>
        </div>

        {!loading && journey && (
          <>
            <RouteComparison
              routes={journey.routes}
              recommendation={journey.recommendation}
              selectedRouteId={selectedRoute?.route_id}
              onSelectRoute={setSelectedRouteId}
              limitationNote={journey.limitation_note}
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
