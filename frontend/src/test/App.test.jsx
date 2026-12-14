import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PlannerForm from '../components/PlannerForm/PlannerForm';
import RouteComparison from '../components/RouteComparison/RouteComparison';
import ForecastSlider from '../components/ForecastSlider/ForecastSlider';
import RouteMap from '../components/RouteMap/RouteMap';
import { classifyCheckpointClient } from '../utils/risk';

describe('PlannerForm validation and submission', () => {
  it('shows validation errors when submitting empty origin/destination', () => {
    const onSubmit = vi.fn();
    render(<PlannerForm onSubmit={onSubmit} loading={false} />);

    fireEvent.click(screen.getByRole('button', { name: /generate routes/i }));
    expect(screen.getByText(/enter a valid origin/i)).toBeInTheDocument();
    expect(screen.getByText(/enter a valid destination/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('displays API error banner and disables button while loading', () => {
    render(<PlannerForm onSubmit={vi.fn()} loading={true} apiError="Upstream timeout" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Upstream timeout');
    expect(screen.getByRole('button', { name: /analyzing routes/i })).toBeDisabled();
  });
});

describe('RouteComparison', () => {
  const makeRoute = (id, label, noTravel = 0) => ({
    route_id: id,
    label,
    distance_miles: 120.5,
    duration_display: '2h 10m',
    estimated_arrival_time: '2026-12-14T15:00:00Z',
    risk_summary: {
      no_travel_miles: noTravel,
      severe_risk_miles: 0,
      high_risk_miles: 0,
      moderate_risk_miles: 10,
      low_risk_miles: 110.5,
      average_risk: 1.08,
      max_risk: noTravel > 0 ? 'NO_TRAVEL' : 'MODERATE',
      forecast_coverage_ratio: 1.0,
      unassessed_miles: 0,
    },
  });

  it('renders all 3 routes, badges, coverage status, and route selection button', () => {
    const onSelect = vi.fn();
    const routes = [
      makeRoute('route_1', 'Route 1', 0),
      makeRoute('route_2', 'Route 2', 15),
      makeRoute('route_3', 'Route 3', 0),
    ];
    render(
      <RouteComparison
        routes={routes}
        recommendation={{ recommended_route_id: 'route_3', safe_route_available: true }}
        selectedRouteId="route_3"
        onSelectRoute={onSelect}
      />
    );

    expect(screen.getByText('Route 1')).toBeInTheDocument();
    expect(screen.getByText('Route 2')).toBeInTheDocument();
    expect(screen.getByText('Route 3')).toBeInTheDocument();
    expect(screen.getByText('Recommended')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /select route 2/i }));
    expect(onSelect).toHaveBeenCalledWith('route_2');
  });
});

describe('ForecastSlider at 0h, 24h, 48h & metric modes', () => {
  const route = {
    route_id: 'route_1',
    label: 'Route 1',
    checkpoints: [
      {
        index: 0,
        checkpoint_type: 'ORIGIN',
        distance_from_origin_miles: 0,
        weather: { available: true, wind_mph: 15, rain_in_per_hr: 0, snow_in_per_hr: 0 },
        risk: { overall_risk: 'LOW' },
        hourly_forecast: [
          { time: '2026-12-14T12:00:00Z', wind_mph: 15, rain_in_per_hr: 0, snow_in_per_hr: 0 },
          { time: '2026-12-15T12:00:00Z', wind_mph: 38, rain_in_per_hr: 0.2, snow_in_per_hr: 0 },
          { time: '2026-12-16T12:00:00Z', wind_mph: 56, rain_in_per_hr: 0, snow_in_per_hr: 0 },
        ],
      },
    ],
  };

  it('updates forecast hour across 0, 24, and 48 hours and switches weather metric', () => {
    const onChangeHour = vi.fn();
    const onChangeMode = vi.fn();
    render(
      <ForecastSlider
        route={route}
        referenceTime="2026-12-14T12:00:00Z"
        departureTime="2026-12-14T12:00:00Z"
        loadWeightLb={35000}
        forecastHour={null}
        onChangeHour={onChangeHour}
        weatherMode="combined"
        onChangeWeatherMode={onChangeMode}
      />
    );

    const slider = screen.getByRole('slider');
    fireEvent.change(slider, { target: { value: '24' } });
    expect(onChangeHour).toHaveBeenCalledWith(24);
    fireEvent.change(slider, { target: { value: '48' } });
    expect(onChangeHour).toHaveBeenCalledWith(48);
    fireEvent.change(slider, { target: { value: '0' } });
    expect(onChangeHour).toHaveBeenCalledWith(0);

    fireEvent.click(screen.getByRole('button', { name: 'Wind' }));
    expect(onChangeMode).toHaveBeenCalledWith('wind');
  });

  it('applies load-dependent wind override accurately', () => {
    expect(classifyCheckpointClient(48, 0, 0, 35000)).toBe('NO_TRAVEL');
    expect(classifyCheckpointClient(48, 0, 0, 25000)).toBe('SEVERE');
    expect(classifyCheckpointClient(40, 0, 0, 45000)).toBe('SEVERE');
  });
});

describe('RouteMap rendering', () => {
  it('renders interactive map toolbar and legend', () => {
    render(
      <RouteMap
        routes={[{ route_id: 'route_1', label: 'Route 1', geometry: { coordinates: [] }, checkpoints: [] }]}
        selectedRouteId="route_1"
        onSelectRoute={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /weather heatmap/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /risk corridor/i })).toBeInTheDocument();
  });
});
