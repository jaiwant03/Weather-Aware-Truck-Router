import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import {
  Layers,
  AlertTriangle,
  MapPin,
  X,
  Maximize2,
  RotateCcw,
  Eye,
} from 'lucide-react';
import RiskBadge from '../RiskBadge/RiskBadge';
import WeatherCanvasOverlay from './WeatherCanvasOverlay';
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
    0, 'rgba(38, 155, 104, 0)',
    0.08, 'rgba(38, 155, 104, 0.45)',
    0.28, 'rgba(38, 155, 104, 0.72)',
    0.50, 'rgba(229, 180, 67, 0.85)',
    0.74, 'rgba(237, 146, 61, 0.92)',
    1, 'rgba(222, 89, 89, 0.96)',
  ],
  wind: [
    'interpolate', ['linear'], ['heatmap-density'],
    0, 'rgba(8, 127, 120, 0)',
    0.08, 'rgba(56, 189, 248, 0.48)',
    0.3, 'rgba(14, 165, 233, 0.76)',
    0.6, 'rgba(229, 180, 67, 0.88)',
    1, 'rgba(222, 89, 89, 0.96)',
  ],
  rain: [
    'interpolate', ['linear'], ['heatmap-density'],
    0, 'rgba(59, 130, 246, 0)',
    0.08, 'rgba(96, 165, 250, 0.50)',
    0.3, 'rgba(37, 99, 235, 0.78)',
    0.65, 'rgba(79, 70, 229, 0.90)',
    1, 'rgba(168, 44, 57, 0.96)',
  ],
  snow: [
    'interpolate', ['linear'], ['heatmap-density'],
    0, 'rgba(103, 232, 249, 0)',
    0.08, 'rgba(103, 232, 249, 0.50)',
    0.3, 'rgba(129, 140, 248, 0.78)',
    0.65, 'rgba(124, 58, 237, 0.90)',
    1, 'rgba(168, 44, 57, 0.96)',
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
        temperature_f: w.temperature_f ?? null,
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
        properties: { role: 'ORIGIN', label: 'O', color: '#087F78' },
      },
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: last.coordinates || [last.longitude, last.latitude] },
        properties: { role: 'DESTINATION', label: 'D', color: '#172421' },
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
  const onSelectRouteRef = useRef(onSelectRoute);
  onSelectRouteRef.current = onSelectRoute;

  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(null);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showRiskCorridor, setShowRiskCorridor] = useState(true);
  const [showCheckpoints, setShowCheckpoints] = useState(true);
  const [selectedCheckpoint, setSelectedCheckpoint] = useState(null);

  const refIso = referenceTime || departureTime;

  const selectedRoute = useMemo(
    () => routes.find((r) => r.route_id === selectedRouteId) || routes[0] || null,
    [routes, selectedRouteId]
  );

  const fitBoundsToCoords = useCallback((coordsList) => {
    const map = mapRef.current;
    if (!map || !coordsList.length) return;
    const bounds = coordsList.reduce(
      (b, c) => b.extend(c),
      new mapboxgl.LngLatBounds(coordsList[0], coordsList[0])
    );
    map.fitBounds(bounds, { padding: 52, duration: 500 });
  }, []);

  const handleFitAllRoutes = useCallback(() => {
    const allCoords = routes.flatMap((r) => r?.geometry?.coordinates || []);
    fitBoundsToCoords(allCoords);
  }, [routes, fitBoundsToCoords]);

  const handleResetSelectedView = useCallback(() => {
    const coords = selectedRoute?.geometry?.coordinates || [];
    fitBoundsToCoords(coords);
  }, [selectedRoute, fitBoundsToCoords]);

  // Initialize Mapbox GL JS once with bright Streets style & compact attribution
  useEffect(() => {
    if (!MAPBOX_TOKEN) {
      setMapError(
        'Mapbox public token (VITE_MAPBOX_ACCESS_TOKEN) is not configured. Add it to frontend/.env to render the interactive map.'
      );
      return;
    }
    if (!containerRef.current || mapRef.current) return;

    let resizeObserver = null;

    try {
      mapboxgl.accessToken = MAPBOX_TOKEN;
      const map = new mapboxgl.Map({
        container: containerRef.current,
        style: 'mapbox://styles/mapbox/streets-v12',
        center: [-96.5, 39.5],
        zoom: 4,
        attributionControl: false,
      });

      map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right');
      map.addControl(new mapboxgl.NavigationControl({ showCompass: true }), 'top-right');
      map.addControl(new mapboxgl.FullscreenControl(), 'top-right');

      map.on('load', () => {
        setMapReady(true);
      });

      map.on('error', (e) => {
        if (e?.error?.message) {
          setMapError(`Mapbox rendering error: ${e.error.message}`);
        }
      });

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          if (mapRef.current) {
            mapRef.current.resize();
          }
        });
        resizeObserver.observe(containerRef.current);
      }

      mapRef.current = map;
    } catch (err) {
      setMapError(`Unable to initialize Mapbox GL JS: ${err.message}`);
    }

    return () => {
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        setMapReady(false);
      }
    };
  }, []);

  // Update GeoJSON sources & layers cleanly without recreating the map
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
          'line-width': ['case', ['==', ['get', 'is_selected'], 1], 8, 4.5],
          'line-opacity': ['case', ['==', ['get', 'is_selected'], 1], 0.96, 0.72],
        },
      });

      map.on('click', 'routes-base-layer', (e) => {
        const rid = e.features?.[0]?.properties?.route_id;
        if (rid && onSelectRouteRef.current) {
          setSelectedCheckpoint(null);
          onSelectRouteRef.current(rid);
        }
      });
      map.on('mouseenter', 'routes-base-layer', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'routes-base-layer', () => {
        map.getCanvas().style.cursor = '';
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
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 4, 1.4, 9, 2.2],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 4, 24, 8, 40, 12, 60],
          'heatmap-opacity': 0.82,
          'heatmap-color': HEATMAP_RAMPS[weatherMode] || HEATMAP_RAMPS.combined,
        },
      });

      map.addLayer({
        id: 'checkpoints-circle-layer',
        type: 'circle',
        source: 'checkpoints-source',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'checkpoint_type'], 'INTERVAL'], 6, 7.5],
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
      showHeatmap && weatherMode === 'combined' ? 'visible' : 'none'
    );
    map.setLayoutProperty(
      'checkpoints-circle-layer',
      'visibility',
      showCheckpoints ? 'visible' : 'none'
    );
    map.setPaintProperty(
      'weather-heatmap-layer',
      'heatmap-color',
      HEATMAP_RAMPS[weatherMode] || HEATMAP_RAMPS.combined
    );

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
          'circle-radius': 11,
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
    fitBoundsToCoords(coords);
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
    showCheckpoints,
    fitBoundsToCoords,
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
            <span>Heatmap</span>
          </button>
          <button
            type="button"
            className={`${styles.toggleBtn} ${showRiskCorridor ? styles.toggleBtnActive : ''}`}
            onClick={() => setShowRiskCorridor((v) => !v)}
          >
            <span>Risk Corridor</span>
          </button>
          <button
            type="button"
            className={`${styles.toggleBtn} ${showCheckpoints ? styles.toggleBtnActive : ''}`}
            onClick={() => setShowCheckpoints((v) => !v)}
          >
            <Eye size={14} />
            <span>Checkpoints</span>
          </button>
          <button
            type="button"
            className={styles.toggleBtn}
            onClick={handleFitAllRoutes}
            title="Fit all routes to map"
          >
            <Maximize2 size={14} />
            <span>Fit All</span>
          </button>
          <button
            type="button"
            className={styles.toggleBtn}
            onClick={handleResetSelectedView}
            title="Reset map view to selected route"
          >
            <RotateCcw size={14} />
            <span>Reset</span>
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
              <div className={styles.loadingOverlay}>Loading interactive navigation map...</div>
            )}
            <div ref={containerRef} className={styles.mapCanvas} />
            <WeatherCanvasOverlay
              mapRef={mapRef}
              mapReady={mapReady}
              route={selectedRoute}
              referenceTime={refIso}
              forecastHour={forecastHour}
              loadWeightLb={loadWeightLb}
              weatherMode={weatherMode}
              visible={showHeatmap}
            />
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
                <span>Temperature:</span>
                <span className="mono">{formatNumber(selectedCheckpoint.temperature_f, 1, '°F')}</span>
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
        <span>Risk: Green=Low, Yellow=Mod, Orange=High, Red=Severe, Dark Red=No Travel</span>
      </div>
    </section>
  );
}
