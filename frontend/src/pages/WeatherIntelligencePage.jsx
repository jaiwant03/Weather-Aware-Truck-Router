import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { CloudSun, Plus, ChevronDown, Check, X, Search } from 'lucide-react';
import AppShell from '../components/Layout/AppShell';
import RouteMap from '../components/RouteMap/RouteMap';
import ForecastSlider from '../components/ForecastSlider/ForecastSlider';
import RiskBadge from '../components/RiskBadge/RiskBadge';
import { extractApiError, getJourney, listJourneys } from '../api/client';
import { formatDateTime, formatNumber, getCheckpointWeatherAtHour } from '../utils/risk';
import styles from './WeatherIntelligencePage.module.css';

export default function WeatherIntelligencePage() {
  const [journeysList, setJourneysList] = useState([]);
  const [journey, setJourney] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [forecastHour, setForecastHour] = useState(0);
  const [weatherMode, setWeatherMode] = useState('combined');
  const [corridorModalOpen, setCorridorModalOpen] = useState(false);
  const [corridorSearch, setCorridorSearch] = useState('');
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
        if (active) setError(extractApiError(err, 'Unable to load weather intelligence.'));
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
      setError(extractApiError(err, 'Unable to load journey weather.'));
    } finally {
      setLoading(false);
    }
  };

  const selectedRoute = useMemo(() => {
    if (!journey?.routes?.length) return null;
    return journey.routes.find((r) => r.route_id === selectedRouteId) || journey.routes[0];
  }, [journey, selectedRouteId]);

  const timelineChartData = useMemo(() => {
    if (!selectedRoute || !journey) return [];
    const cps = selectedRoute.checkpoints || [];
    const refIso = journey.created_at || journey.departure_time;
    const points = [];
    for (let h = 0; h <= 48; h += 3) {
      let maxWind = 0;
      let maxRain = 0;
      let maxSnow = 0;
      for (const cp of cps) {
        const w = getCheckpointWeatherAtHour(cp, refIso, h, journey.load_weight_lb);
        if (w.wind_mph != null) maxWind = Math.max(maxWind, w.wind_mph);
        if (w.rain_in_per_hr != null) maxRain = Math.max(maxRain, w.rain_in_per_hr);
        if (w.snow_in_per_hr != null) maxSnow = Math.max(maxSnow, w.snow_in_per_hr);
      }
      points.push({
        hour: `+${h}h`,
        wind: Number(maxWind.toFixed(1)),
        rain: Number(maxRain.toFixed(2)),
        snow: Number(maxSnow.toFixed(2)),
      });
    }
    return points;
  }, [selectedRoute, journey]);

  return (
    <AppShell
      title="Weather Intelligence"
      subtitle="0–48 hour corridor wind, rain, snowfall, and checkpoint risk timeline"
    >
      <div className={styles.stack}>
        {journeysList.length > 0 && journey && (
          <div className={styles.selectorBar}>
            <div className={styles.selectorInfo}>
              <span className={styles.selectorLabel}>Active Corridor</span>
              <strong className={styles.selectorValue}>
                {journey.origin_name} → {journey.destination_name}
              </strong>
            </div>
            {journeysList.length > 1 && (
              <button
                type="button"
                className={styles.changeCorridorBtn}
                onClick={() => {
                  setCorridorSearch('');
                  setCorridorModalOpen(true);
                }}
              >
                <span>Switch Corridor ({journeysList.length})</span>
                <ChevronDown size={15} />
              </button>
            )}
          </div>
        )}

        {corridorModalOpen && (
          <div
            className={styles.modalBackdrop}
            role="dialog"
            aria-modal="true"
            aria-labelledby="corridor-modal-title"
            onClick={() => setCorridorModalOpen(false)}
          >
            <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
              <div className={styles.modalHeader}>
                <div>
                  <h2 id="corridor-modal-title">Select Corridor</h2>
                  <p>Choose a saved journey to inspect its 48-hour weather timeline.</p>
                </div>
                <button
                  type="button"
                  className={styles.modalCloseBtn}
                  onClick={() => setCorridorModalOpen(false)}
                  aria-label="Close corridor selector"
                >
                  <X size={18} />
                </button>
              </div>

              <div className={styles.modalSearchWrap}>
                <Search size={15} className={styles.modalSearchIcon} />
                <input
                  type="text"
                  className={styles.modalSearchInput}
                  placeholder="Filter by origin or destination..."
                  value={corridorSearch}
                  onChange={(e) => setCorridorSearch(e.target.value)}
                />
              </div>

              <div className={styles.modalList}>
                {journeysList
                  .filter((j) => {
                    const q = corridorSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      j.origin_name.toLowerCase().includes(q) ||
                      j.destination_name.toLowerCase().includes(q)
                    );
                  })
                  .map((j) => {
                    const isActive = j.id === journey?.id;
                    return (
                      <button
                        key={j.id}
                        type="button"
                        className={`${styles.corridorOption} ${
                          isActive ? styles.corridorOptionActive : ''
                        }`}
                        onClick={() => {
                          setCorridorModalOpen(false);
                          if (j.id !== journey?.id) {
                            handleSwitchJourney(j.id);
                          }
                        }}
                      >
                        <div className={styles.corridorOptionMain}>
                          <strong>
                            {j.origin_name} → {j.destination_name}
                          </strong>
                          <span>
                            Departs {formatDateTime(j.departure_time)} ·{' '}
                            {Number(j.load_weight_lb).toLocaleString()} lb ·{' '}
                            {j.sampling_interval_miles} mi
                          </span>
                        </div>
                        <div className={styles.corridorOptionRight}>
                          <span
                            className={`${styles.statusPill} ${
                              j.safe_route_available ? styles.statusSafe : styles.statusDanger
                            }`}
                          >
                            {j.safe_route_available ? 'Safe' : 'No Travel'}
                          </span>
                          {isActive && <Check size={16} className={styles.activeCheck} />}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {loading && <div className={`skeleton ${styles.skeletonBox}`} />}

        {error && (
          <div className={styles.errorBox} role="alert">
            {error}
          </div>
        )}

        {!loading && !error && !journey && (
          <div className={styles.emptyBox}>
            <CloudSun size={30} className={styles.emptyIcon} />
            <h3>No Corridor Weather Loaded</h3>
            <p>Plan a route first to inspect live Open-Meteo 48-hour corridor weather.</p>
            <Link to="/planner" className={styles.emptyBtn}>
              <Plus size={15} />
              <span>Plan a Journey</span>
            </Link>
          </div>
        )}

        {!loading && !error && journey && selectedRoute && (
          <>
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

            <RouteMap
              routes={journey.routes}
              recommendedRouteId={journey.recommendation?.recommended_route_id}
              selectedRouteId={selectedRoute.route_id}
              onSelectRoute={setSelectedRouteId}
              referenceTime={journey.created_at}
              departureTime={journey.departure_time}
              loadWeightLb={journey.load_weight_lb}
              forecastHour={forecastHour}
              weatherMode={weatherMode}
            />

            <section className={styles.chartCard}>
              <h3>48-Hour Peak Corridor Wind (mph)</h3>
              <div className={styles.chartWrap}>
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={timelineChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8EDE7" />
                    <XAxis dataKey="hour" tick={{ fontSize: 12 }} />
                    <YAxis unit=" mph" tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="wind"
                      stroke="#087F78"
                      fill="rgba(8, 127, 120, 0.18)"
                      strokeWidth={2.5}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className={styles.cpCardsGrid} aria-label="Checkpoint Weather Slice">
              {(selectedRoute.checkpoints || []).map((cp) => {
                const w = getCheckpointWeatherAtHour(
                  cp,
                  journey.created_at || journey.departure_time,
                  forecastHour,
                  journey.load_weight_lb
                );
                return (
                  <div key={cp.index} className={styles.cpCard}>
                    <div className={styles.cpTop}>
                      <strong>
                        #{cp.index + 1} · {Number(cp.distance_from_origin_miles).toFixed(1)} mi
                      </strong>
                      <RiskBadge level={w.overall_risk} size="sm" />
                    </div>
                    <div className={styles.cpMeta}>
                      <span>ETA: {formatDateTime(cp.estimated_arrival_time)}</span>
                    </div>
                    <div className={styles.cpStats}>
                      <span>Wind: {formatNumber(w.wind_mph, 1, 'mph')}</span>
                      <span>Rain: {formatNumber(w.rain_in_per_hr, 2, 'in/hr')}</span>
                      <span>Snow: {formatNumber(w.snow_in_per_hr, 2, 'in/hr')}</span>
                    </div>
                  </div>
                );
              })}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
