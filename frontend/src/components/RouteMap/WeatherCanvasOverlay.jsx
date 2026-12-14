import React, { useEffect, useRef } from 'react';
import { getCheckpointWeatherAtHour } from '../../utils/risk';

function drawWindArrow(ctx, x, y, angleRad, length, alpha, speedRatio) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.globalAlpha = alpha;

  const strokeColor = speedRatio > 0.6 ? '#0369a1' : '#087F78';
  ctx.lineCap = 'round';

  // Subtle white halo for contrast over bright roads
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = speedRatio > 0.6 ? 4.4 : 3.8;
  ctx.beginPath();
  ctx.moveTo(-length * 0.55, 0);
  ctx.quadraticCurveTo(0, -4.5, length * 0.45, 0);
  ctx.stroke();

  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = speedRatio > 0.6 ? 2.9 : 2.4;

  ctx.beginPath();
  ctx.moveTo(-length * 0.55, 0);
  ctx.quadraticCurveTo(0, -4.5, length * 0.45, 0);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(length * 0.45 + 6, 0);
  ctx.lineTo(length * 0.45 - 4, -4.8);
  ctx.lineTo(length * 0.45 - 4, 4.8);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawRaindrop(ctx, x, y, size, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.18); // subtle natural rain slant
  ctx.globalAlpha = alpha;

  ctx.fillStyle = '#2563eb';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 0.8;

  ctx.beginPath();
  ctx.moveTo(0, -size * 1.4);
  ctx.quadraticCurveTo(size * 0.85, size * 0.2, 0, size * 1.1);
  ctx.quadraticCurveTo(-size * 0.85, size * 0.2, 0, -size * 1.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawSnowflake(ctx, x, y, radius, alpha, rotation) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3.0;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    const a = (i * Math.PI) / 3;
    const dx = Math.cos(a) * radius;
    const dy = Math.sin(a) * radius;
    ctx.beginPath();
    ctx.moveTo(-dx, -dy);
    ctx.lineTo(dx, dy);
    ctx.stroke();
  }

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.9;
  for (let i = 0; i < 3; i += 1) {
    const a = (i * Math.PI) / 3;
    const dx = Math.cos(a) * radius;
    const dy = Math.sin(a) * radius;
    ctx.beginPath();
    ctx.moveTo(-dx, -dy);
    ctx.lineTo(dx, dy);
    ctx.stroke();
  }

  ctx.restore();
}

export default function WeatherCanvasOverlay({
  mapRef,
  mapReady,
  route,
  referenceTime,
  forecastHour,
  loadWeightLb,
  weatherMode,
  visible,
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const map = mapRef?.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const clearCanvas = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    if (!visible || !mapReady || !map || !route || weatherMode === 'combined') {
      clearCanvas();
      return undefined;
    }

    const syncSize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncSize();

    // Build deterministic particle emitters from real checkpoint weather measurements
    const cps = route.checkpoints || [];
    const emitters = [];

    for (let idx = 0; idx < cps.length; idx += 1) {
      const cp = cps[idx];
      const coords = cp.coordinates || [cp.longitude, cp.latitude];
      const w = getCheckpointWeatherAtHour(cp, referenceTime, forecastHour, loadWeightLb);

      if (weatherMode === 'wind') {
        const windMph = w.wind_mph;
        if (windMph === null || windMph === undefined || windMph <= 0) continue;

        // Meteorological wind_direction_deg = direction wind blows FROM; add 180 for travel vector
        let travelAngleRad = 0;
        if (w.wind_direction_deg !== null && w.wind_direction_deg !== undefined) {
          const travelBearingDeg = (w.wind_direction_deg + 180) % 360;
          travelAngleRad = ((travelBearingDeg - 90) * Math.PI) / 180;
        } else if (idx < cps.length - 1) {
          const next = cps[idx + 1].coordinates || [cps[idx + 1].longitude, cps[idx + 1].latitude];
          travelAngleRad = Math.atan2(-(next[1] - coords[1]), next[0] - coords[0]);
        }

        const speedRatio = Math.min(1, windMph / 55);
        const count = windMph >= 35 ? 6 : windMph >= 20 ? 4 : 3;
        const speed = 0.28 + speedRatio * 0.55;

        for (let p = 0; p < count; p += 1) {
          const spreadAngle = ((p / count) * Math.PI * 2) + idx * 0.7;
          const radiusPx = 16 + (p % 3) * 12;
          emitters.push({
            coords,
            offsetX: Math.cos(spreadAngle) * radiusPx,
            offsetY: Math.sin(spreadAngle) * radiusPx,
            phase: (p / count + idx * 0.13) % 1,
            speed,
            angle: travelAngleRad,
            speedRatio,
            value: windMph,
          });
        }
      } else if (weatherMode === 'rain') {
        const rain = w.rain_in_per_hr;
        if (rain === null || rain === undefined || rain <= 0) continue;

        const count = rain >= 0.25 ? 8 : rain >= 0.1 ? 5 : 3;
        const speed = 0.55 + Math.min(0.6, rain * 0.8);

        for (let p = 0; p < count; p += 1) {
          emitters.push({
            coords,
            offsetX: ((p - (count - 1) / 2) * 11) + ((idx % 2) * 4),
            offsetY: -22 + (p % 3) * 7,
            phase: (p / count + idx * 0.19) % 1,
            speed,
            size: rain >= 0.25 ? 7.0 : 5.8,
          });
        }
      } else if (weatherMode === 'snow') {
        const snow = w.snow_in_per_hr;
        if (snow === null || snow === undefined || snow <= 0) continue;

        const count = snow >= 1.0 ? 8 : snow >= 0.5 ? 5 : 3;
        const speed = 0.25 + Math.min(0.25, snow * 0.15);

        for (let p = 0; p < count; p += 1) {
          emitters.push({
            coords,
            offsetX: (p - (count - 1) / 2) * 12,
            offsetY: -22 + (p % 3) * 7,
            phase: (p / count + idx * 0.23) % 1,
            speed,
            radius: snow >= 1.0 ? 8.8 : 7.5,
          });
        }
      }
    }

    if (emitters.length === 0) {
      clearCanvas();
      return undefined;
    }

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = null;
    const startMs = performance.now();

    const renderFrame = (nowMs) => {
      syncSize();
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : canvas.width;
      const h = parent ? parent.clientHeight : canvas.height;
      ctx.clearRect(0, 0, w, h);

      const elapsedSec = prefersReduced ? 0.5 : (nowMs - startMs) / 1000;

      for (const em of emitters) {
        const pt = map.project(em.coords);
        if (pt.x < -60 || pt.x > w + 60 || pt.y < -60 || pt.y > h + 60) continue;

        const t = prefersReduced ? 0.5 : (elapsedSec * em.speed + em.phase) % 1;
        const alpha = prefersReduced ? 0.85 : Math.sin(t * Math.PI) * 0.9;

        if (weatherMode === 'wind') {
          const travelDist = 42 * (t - 0.5);
          const x = pt.x + em.offsetX + Math.cos(em.angle) * travelDist;
          const y = pt.y + em.offsetY + Math.sin(em.angle) * travelDist;
          drawWindArrow(ctx, x, y, em.angle, 26 + em.speedRatio * 12, alpha, em.speedRatio);
        } else if (weatherMode === 'rain') {
          const fallDist = t * 44;
          const x = pt.x + em.offsetX - t * 6;
          const y = pt.y + em.offsetY + fallDist;
          drawRaindrop(ctx, x, y, em.size, alpha);
        } else if (weatherMode === 'snow') {
          const fallDist = t * 42;
          const driftX = Math.sin(t * Math.PI * 2 + em.phase * 6) * 9;
          const x = pt.x + em.offsetX + driftX;
          const y = pt.y + em.offsetY + fallDist;
          drawSnowflake(ctx, x, y, em.radius, alpha, t * Math.PI);
        }
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame(startMs);

    const handleResize = () => syncSize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      clearCanvas();
    };
  }, [mapRef, mapReady, route, referenceTime, forecastHour, loadWeightLb, weatherMode, visible]);

  if (!visible || weatherMode === 'combined') {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 3,
      }}
    />
  );
}
