import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Mock ResizeObserver for Recharts
globalThis.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Mock mapbox-gl for jsdom unit tests
vi.mock('mapbox-gl', () => ({
  default: {
    accessToken: '',
    Map: class MockMap {
      addControl() {}
      on() {}
      remove() {}
      resize() {}
      getSource() {}
      addSource() {}
      addLayer() {}
      setLayoutProperty() {}
      setPaintProperty() {}
      fitBounds() {}
      project() {
        return { x: 0, y: 0 };
      }
      getCanvas() {
        return { style: {} };
      }
    },
    NavigationControl: class MockNav {},
    FullscreenControl: class MockFullscreen {},
    AttributionControl: class MockAttribution {},
    LngLatBounds: class MockBounds {
      extend() {
        return this;
      }
    },
  },
}));
