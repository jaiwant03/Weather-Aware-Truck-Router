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
      getSource() {}
      addSource() {}
      addLayer() {}
      setLayoutProperty() {}
      fitBounds() {}
      getCanvas() {
        return { style: {} };
      }
    },
    NavigationControl: class MockNav {},
    LngLatBounds: class MockBounds {
      extend() {
        return this;
      }
    },
  },
}));
