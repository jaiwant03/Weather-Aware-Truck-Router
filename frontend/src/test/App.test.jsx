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
  const routes = [
    {
      route_id: 'route_1',
      label: 'Route 1',
      distance_miles: 120.5,
      duration_display: '2h 10m',
      estimated_arrival_time: '2026-12-14T15:00:00Z',
      weather_summary: 'Max LOW',
      risk_summary: {
        no_travel_miles: 0,
        severe_risk_miles: 0,
        high_risk_miles: 0,
        moderate_risk_miles: 10,
        low_risk_miles: 110.5,
        average_risk: 1.08,
        max_risk: 'MODERATE',
      },
    },
    {
      route_id: 'route_2',
      label: 'Route 2',
      distance_miles: 115.0,
      duration_display: '1h 55m',
      estimated_arrival_time: '2026-12-14T14:45:00Z',
      weather_summary: 'Max NO_TRAVEL',
      risk_summary: {
        no_travel_miles: 15,
        severe_risk_miles: 0,
        high_risk_miles: 0,
        moderate_risk_miles: 0,
        low_risk_miles: 100,
        average_risk: 1.52,
        max_risk: 'NO_TRAVEL',
      },
    },
  ];

  it('renders recommended and NO_TRAVEL badges and handles route selection', () => {
    const onSelect = vi.fn();
    render(
      <RouteComparison
        routes={routes}
        recommendation={{ recommended_route_id: 'route_1', safe_route_available: true }}
        selectedRouteId="route_1"
        onSelectRoute={onSelect}
      />
    );

    expect(screen.getByText('Recommended')).toBeInTheDocument();
    expect(screen.getAllByText('No Travel').length).toBeGreaterThanOrEqual(2);
    fireEvent.click(screen.getByText('Route 2'));
    expect(onSelect).toHaveBeenCalledWith('route_2');
  });
});

describe('ForecastSlider & client risk rules', () => {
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
          { time: '2026-12-14T15:00:00Z', wind_mph: 48, rain_in_per_hr: 0, snow_in_per_hr: 0 },
        ],
      },
    ],
  };

  it('updates forecast hour when slider changes', () => {
    const onChangeHour = vi.fn();
    render(
      <ForecastSlider
        route={route}
        departureTime="2026-12-14T12:00:00Z"
        loadWeightLb={35000}
        forecastHour={null}
        onChangeHour={onChangeHour}
      />
    );

    const slider = screen.getByRole('slider');
    fireEvent.change(slider, { target: { value: '3' } });
    expect(onChangeHour).toHaveBeenCalledWith(3);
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
