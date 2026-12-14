import axios from 'axios';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 90000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function extractApiError(error, fallback = 'Request failed. Please try again.') {
  if (error?.response?.data) {
    const data = error.response.data;
    if (typeof data.error === 'string' && data.error.trim()) {
      return data.error;
    }
    if (typeof data.detail === 'string' && data.detail.trim()) {
      return data.detail;
    }
  }
  if (error?.code === 'ECONNABORTED') {
    return 'Request timed out while contacting the routing/weather service.';
  }
  if (error?.message) {
    return error.message;
  }
  return fallback;
}

export async function fetchHealth() {
  const { data } = await apiClient.get('/health/');
  return data;
}

export async function searchPlaces(query, limit = 5) {
  const { data } = await apiClient.post('/geocoding/search/', { query, limit });
  return data.results || [];
}

export async function generateRoutes(payload) {
  const { data } = await apiClient.post('/routes/generate/', payload);
  return data;
}

export async function listJourneys(limit = 25) {
  const { data } = await apiClient.get('/journeys/', { params: { limit } });
  return data.journeys || [];
}

export async function getJourney(id) {
  const { data } = await apiClient.get(`/journeys/${id}/`);
  return data;
}

export async function deleteJourney(id) {
  const { data } = await apiClient.delete(`/journeys/${id}/`);
  return data;
}

export async function getJourneyForecast(id, hour = null) {
  const params = hour !== null ? { hour } : {};
  const { data } = await apiClient.get(`/journeys/${id}/forecast/`, { params });
  return data;
}
