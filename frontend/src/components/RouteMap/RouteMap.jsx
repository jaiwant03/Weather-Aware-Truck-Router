import React, { useEffect, useMemo, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { Layers, AlertTriangle, MapPin, X } from 'lucide-react';
import RiskBadge from '../RiskBadge/RiskBadge';
import {
  computeWeatherIntensity,
  formatDateTime,
  formatNumber,
  getCheckpointWeatherAtHour,
  getRiskMeta,
  ROUTE_COLORS,
} from '../../utils/risk';
import styles from './RouteMap.module.css';

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || '';

const HEATMAP_RAMPS = {
  combined: [
    'interpolate', ['linear'], ['heatmap-density'],
    0, 'rgba(16, 185, 129, 0)',
    0.08, 'rgba(16, 185, 129, 0.38)',
    0.25, 'rgba(16, 185, 129, 0.65)',
    0.48, 'rgba(245, 158, 11, 0.78)',
    0.72, 'rgba(249, 115, 22, 0.88)',
    1, 'rgba(239, 68, 68, 0.95)',
  ],
  wind: [
    'interpolate', ['linear'], ['heatmap-density'],
    0, 'rgba(14, 165, 233, 0)',
    0.08, 'rgba(56, 189, 248, 0.42)',
    0.3, 'rgba(14, 165, 233, 0.70)',
    0.6, 'rgba(245, 158, 11, 0.85)',
    1, 'rgba(239, 68, 68, 0.95)',
  ],
  rain: [
    'interpolate', ['linear'], ['heatmap-density'],
    0, 'rgba(59, 130, 246, 0)',
    0.08, 'rgba(96, 165, 250, 0.45)',
    0.3, 'rgba(37, 99, 235, 0.75)',
    0.65, 'rgba(79, 70, 229, 0.88)',
    1, 'rgba(220, 38, 38, 0.95)',
  ],
  snow: [
    'interpolate', ['linear'], ['heatmap-density'],
    0, 'rgba(103, 232, 249, 0)',
    0.08, 'rgba(103, 232, 249, 0.45)',
    0.3, 'rgba(129, 140, 248, 0.75)',
    0.65, 'rgba(124, 58, 237, 0.88)',
    1, 'rgba(190, 18, 60, 0.95)',
  ],
};

function buildCheckpointGeoJson(route, referenceTime, forecastHour, loadWeightLb, weatherMode) {
  if (!route) return { type: 'FeatureCollection', features: [] };
  const features = (route.checkpoints || []).map((cp) => {
    const w = getCheckpointWeatherAtHour(cp, referenceTime, forecastHour, loadWeightLb);
    const intensity = computeWeatherIntensity(
      w.wind_mph,
      w.rain_in_per_hr,
      w.snow_in_per_hr,
      weatherMode
    );
    const riskMeta = getRiskMeta(w.overall_risk);
    return {
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: cp.coordinates || [cp.longitude, cp.latitude],
      },
      properties: {
        index: cp.index,
        checkpoint_type: cp.checkpoint_type,
        distance_miles: cp.distance_from_origin_miles,
        arrival_time: cp.estimated_arrival_time,
        base_weather_risk: w.base_weather_risk || 'UNKNOWN',
        overall_risk: w.overall_risk,
        risk_reason: w.risk_reason || '',
        risk_color: riskMeta.color,
        intensity,
        wind_mph: w.wind_mph,
        rain_in_per_hr: w.rain_in_per_hr,
        snow_in_per_hr: w.snow_in_per_hr,
        available: Boolean(w.available),
      },
    };
  });
  return { type: 'FeatureCollection', features };
}

function buildEndpointsGeoJson(route) {
  const cps = route?.checkpoints || [];
  if (!cps.length) return { type: 'FeatureCollection', features: [] };
  const first = cps[0];
  const last = cps[cps.length - 1];
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: first.coordinates || [first.longitude, first.latitude] },
        properties: { role: 'ORIGIN', label: 'O', color: '#0f172a' },
      },
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: last.coordinates || [last.longitude, last.latitude] },
        properties: { role: 'DESTINATION', label: 'D', color: '#1d4ed8' },
      },
    ],
  };
}

function buildCorridorSegmentsGeoJson(route, referenceTime, forecastHour, loadWeightLb) {
  const coords = route?.geometry?.coordinates || [];
  const cps = route?.checkpoints || [];
  if (coords.length < 2 || cps.length === 0) {
    return { type: 'FeatureCollection', features: [] };
  }

  const features = [];
  const totalCoords = coords.length;
  for (let i = 0; i < totalCoords - 1; i += 1) {
    const cpIdx = Math.min(
      cps.length - 1,
      Math.floor((i / Math.max(1, totalCoords - 1)) * cps.length)
    );
    const cp = cps[cpIdx];
    const w = getCheckpointWeatherAtHour(cp, referenceTime, forecastHour, loadWeightLb);
    const color = getRiskMeta(w.overall_risk).color;
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [coords[i], coords[i + 1]],
      },
      properties: {
        overall_risk: w.overall_risk,
        risk_color: color,
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

export default function RouteMap({
  routes = [],
  recommendedRouteId,
  selectedRouteId,
  onSelectRoute,
  referenceTime,
  departureTime,
  loadWeightLb,
  forecastHour,
  weatherMode = 'combined',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(null);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showRiskCorridor, setShowRiskCorridor] = useState(true);
  const [selectedCheckpoint, setSelectedCheckpoint] = useState(null);

  const refIso = referenceTime || departureTime;

  const selectedRoute = useMemo(
    () => routes.find((r) => r.route_id === selectedRouteId) || routes[0] || null,
    [routes, selectedRouteId]
  );

  // Initialize Mapbox GL JS once (never recreated on slider changes)
  useEffect(() => {
    if (!MAPBOX_TOKEN) {
      setMapError(
        'Mapbox public token (VITE_MAPBOX_ACCESS_TOKEN) is not configured. Add it to frontend/.env to render the interactive map.'
      );
      return;
    }
    if (!containerRef.current || mapRef.current) return;

    try {
      mapboxgl.accessToken = MAPBOX_TOKEN;
      const map = new mapboxgl.Map({
        container: containerRef.current,
        style: 'mapbox://styles/mapbox/light-v11',
        center: [-96.5, 39.5],
        zoom: 3.8,
      });

      map.addControl(new mapboxgl.NavigationControl(), 'top-right');

      map.on('load', () => {
        setMapReady(true);
      });

      map.on('error', (e) => {
        if (e?.error?.message) {
          setMapError(`Mapbox rendering error: ${e.error.message}`);
        }
      });

      mapRef.current = map;
    } catch (err) {
      setMapError(`Unable to initialize Mapbox GL JS: ${err.message}`);
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        setMapReady(false);
      }
    };
  }, []);

  // Update GeoJSON sources & layers cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !routes.length) return;

    const routeFeatures = routes.map((r, idx) => ({
      type: 'Feature',
      geometry: r.geometry,
      properties: {
        route_id: r.route_id,
        color: ROUTE_COLORS[idx % ROUTE_COLORS.length],
        is_selected: r.route_id === selectedRoute?.route_id ? 1 : 0,
        is_recommended: r.route_id === recommendedRouteId ? 1 : 0,
      },
    }));

    const routesData = { type: 'FeatureCollection', features: routeFeatures };
    if (map.getSource('routes-source')) {
      map.getSource('routes-source').setData(routesData);
    } else {
      map.addSource('routes-source', { type: 'geojson', data: routesData });
      map.addLayer({
        id: 'routes-base-layer',
        type: 'line',
        source: 'routes-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['case', ['==', ['get', 'is_selected'], 1], 7, 4],
          'line-opacity': ['case', ['==', ['get', 'is_selected'], 1], 0.92, 0.65],
        },
      });
    }

    const corridorData = buildCorridorSegmentsGeoJson(
      selectedRoute,
      refIso,
      forecastHour,
      loadWeightLb
    );
    if (map.getSource('corridor-risk-source')) {
      map.getSource('corridor-risk-source').setData(corridorData);
    } else {
      map.addSource('corridor-risk-source', { type: 'geojson', data: corridorData });
      map.addLayer({
        id: 'corridor-risk-layer',
        type: 'line',
        source: 'corridor-risk-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'risk_color'],
          'line-width': 3.5,
          'line-opacity': 0.95,
        },
      });
    }
    map.setLayoutProperty(
      'corridor-risk-layer',
      'visibility',
      showRiskCorridor ? 'visible' : 'none'
    );

    const cpData = buildCheckpointGeoJson(
      selectedRoute,
      refIso,
      forecastHour,
      loadWeightLb,
      weatherMode
    );
    if (map.getSource('checkpoints-source')) {
      map.getSource('checkpoints-source').setData(cpData);
    } else {
      map.addSource('checkpoints-source', { type: 'geojson', data: cpData });

      map.addLayer({
        id: 'weather-heatmap-layer',
        type: 'heatmap',
        source: 'checkpoints-source',
        paint: {
          'heatmap-weight': ['coalesce', ['get', 'intensity'], 0],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 4, 1.3, 9, 2.1],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 4, 24, 8, 40, 12, 60],
          'heatmap-opacity': 0.8,
          'heatmap-color': HEATMAP_RAMPS[weatherMode] || HEATMAP_RAMPS.combined,
        },
      });

      map.addLayer({
        id: 'checkpoints-circle-layer',
        type: 'circle',
        source: 'checkpoints-source',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'checkpoint_type'], 'INTERVAL'], 5.5, 7],
          'circle-color': ['get', 'risk_color'],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });

      map.on('click', 'checkpoints-circle-layer', (e) => {
        const feat = e.features?.[0];
        if (feat?.properties) {
          setSelectedCheckpoint({
            ...feat.properties,
            coordinates: feat.geometry.coordinates,
          });
        }
      });

      map.on('mouseenter', 'checkpoints-circle-layer', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'checkpoints-circle-layer', () => {
        map.getCanvas().style.cursor = '';
      });
    }

    map.setLayoutProperty(
      'weather-heatmap-layer',
      'visibility',
      showHeatmap ? 'visible' : 'none'
    );
    map.setPaintProperty(
      'weather-heatmap-layer',
      'heatmap-color',
      HEATMAP_RAMPS[weatherMode] || HEATMAP_RAMPS.combined
    );

    // Distinct Origin & Destination markers
    const endpointsData = buildEndpointsGeoJson(selectedRoute);
    if (map.getSource('endpoints-source')) {
      map.getSource('endpoints-source').setData(endpointsData);
    } else {
      map.addSource('endpoints-source', { type: 'geojson', data: endpointsData });
      map.addLayer({
        id: 'endpoints-circle-layer',
        type: 'circle',
        source: 'endpoints-source',
        paint: {
          'circle-radius': 10,
          'circle-color': ['get', 'color'],
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#ffffff',
        },
      });
      map.addLayer({
        id: 'endpoints-label-layer',
        type: 'symbol',
        source: 'endpoints-source',
        layout: {
          'text-field': ['get', 'label'],
          'text-size': 11,
          'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
        },
        paint: { 'text-color': '#ffffff' },
      });
    }

    const coords = selectedRoute?.geometry?.coordinates || [];
    if (coords.length > 1) {
      const bounds = coords.reduce(
        (b, c) => b.extend(c),
        new mapboxgl.LngLatBounds(coords[0], coords[0])
      );
      map.fitBounds(bounds, { padding: 48, duration: 500 });
    }
  }, [
    mapReady,
    routes,
    selectedRoute,
    recommendedRouteId,
    refIso,
    loadWeightLb,
    forecastHour,
    weatherMode,
    showHeatmap,
    showRiskCorridor,
  ]);

  return (
    <section className={styles.wrapper} aria-label="Interactive Route and Weather Map">
      <div className={styles.toolbar}>
        <div className={styles.routeTabs}>
          {routes.map((r, idx) => (
            <button
              key={r.route_id}
              type="button"
              className={`${styles.routeTab} ${
                selectedRoute?.route_id === r.route_id ? styles.routeTabActive : ''
              }`}
              onClick={() => {
                setSelectedCheckpoint(null);
                onSelectRoute(r.route_id);
              }}
            >
              <span
                className={styles.dot}
                style={{ backgroundColor: ROUTE_COLORS[idx % ROUTE_COLORS.length] }}
              />
              <span>{r.label}</span>
              {r.route_id === recommendedRouteId && <span className={styles.star}>★</span>}
            </button>
          ))}
        </div>

        <div className={styles.layerToggles}>
          <button
            type="button"
            className={`${styles.toggleBtn} ${showHeatmap ? styles.toggleBtnActive : ''}`}
            onClick={() => setShowHeatmap((v) => !v)}
          >
            <Layers size={14} />
            <span>Weather Heatmap</span>
          </button>
          <button
            type="button"
            className={`${styles.toggleBtn} ${showRiskCorridor ? styles.toggleBtnActive : ''}`}
            onClick={() => setShowRiskCorridor((v) => !v)}
          >
            <span>Risk Corridor</span>
          </button>
        </div>
      </div>

      <div className={styles.mapFrame}>
        {mapError ? (
          <div className={styles.errorState} role="alert">
            <AlertTriangle size={24} />
            <div>
              <strong>Map Unavailable</strong>
              <p>{mapError}</p>
            </div>
          </div>
        ) : (
          <>
            {!mapReady && (
              <div className={styles.loadingOverlay}>Loading interactive Mapbox corridor...</div>
            )}
            <div ref={containerRef} className={styles.mapCanvas} />
          </>
        )}

        {selectedCheckpoint && (
          <div className={styles.checkpointPopup} role="dialog" aria-label="Checkpoint Details">
            <div className={styles.popupHeader}>
              <div className={styles.popupTitle}>
                <MapPin size={14} />
                <span>
                  Checkpoint #{Number(selectedCheckpoint.index) + 1} ({selectedCheckpoint.checkpoint_type})
                </span>
              </div>
              <button
                type="button"
                className={styles.popupClose}
                onClick={() => setSelectedCheckpoint(null)}
                aria-label="Close checkpoint details"
              >
                <X size={14} />
              </button>
            </div>
            <div className={styles.popupBody}>
              <div className={styles.popupGrid}>
                <span>ETA:</span>
                <span>{formatDateTime(selectedCheckpoint.arrival_time)}</span>
                <span>Distance:</span>
                <span className="mono">{Number(selectedCheckpoint.distance_miles).toFixed(1)} mi</span>
                <span>Wind:</span>
                <span className="mono">{formatNumber(selectedCheckpoint.wind_mph, 1, 'mph')}</span>
                <span>Rain:</span>
                <span className="mono">
                  {formatNumber(selectedCheckpoint.rain_in_per_hr, 2, 'in/hr')}
                </span>
                <span>Snow:</span>
                <span className="mono">
                  {formatNumber(selectedCheckpoint.snow_in_per_hr, 2, 'in/hr')}
                </span>
                <span>Load Weight:</span>
                <span className="mono">
                  {loadWeightLb ? `${Number(loadWeightLb).toLocaleString()} lb` : '—'}
                </span>
                <span>Base Weather Risk:</span>
                <span>
                  <RiskBadge level={selectedCheckpoint.base_weather_risk} size="sm" />
                </span>
                <span>Load-Adjusted Risk:</span>
                <span>
                  <RiskBadge level={selectedCheckpoint.overall_risk} size="sm" />
                </span>
              </div>
              {selectedCheckpoint.risk_reason && (
                <div className={styles.popupReason}>{selectedCheckpoint.risk_reason}</div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className={styles.legend}>
        <span>Routes: ■ Blue (R1) ■ Purple (R2) ■ Orange (R3)</span>
        <span>|</span>
        <span>O = Origin, D = Destination, ● = Checkpoints</span>
        <span>|</span>
        <span>Inner Line = Risk Corridor (Green=Low, Yellow=Mod, Orange=High, Red=Severe, Dark Red=No Travel)</span>
      </div>
    </section>
  );
}
