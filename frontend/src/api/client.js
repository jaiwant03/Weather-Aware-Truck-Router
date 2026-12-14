import axios from 'axios';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const TOKEN_KEY = 'haulwise_auth_token';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function getStoredToken() {
  return window.localStorage.getItem(TOKEN_KEY) || window.sessionStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token, rememberMe = true) {
  window.localStorage.removeItem(TOKEN_KEY);
  window.sessionStorage.removeItem(TOKEN_KEY);
  if (!token) return;
  if (rememberMe) {
    window.localStorage.setItem(TOKEN_KEY, token);
  } else {
    window.sessionStorage.setItem(TOKEN_KEY, token);
  }
}

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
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
    if (data.details && typeof data.details === 'object') {
      const firstKey = Object.keys(data.details)[0];
      const firstVal = data.details[firstKey];
      if (Array.isArray(firstVal) && firstVal[0]) return String(firstVal[0]);
      if (typeof firstVal === 'string') return firstVal;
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

// Auth APIs
export async function signupUser(payload) {
  const { data } = await apiClient.post('/auth/signup/', payload);
  return data;
}

export async function loginUser(payload) {
  const { data } = await apiClient.post('/auth/login/', payload);
  return data;
}

export async function logoutUser() {
  const { data } = await apiClient.post('/auth/logout/');
  return data;
}

export async function fetchCurrentUser() {
  const { data } = await apiClient.get('/auth/me/');
  return data.user;
}

export async function updateUserProfile(payload) {
  const { data } = await apiClient.patch('/auth/me/', payload);
  return data.user;
}
