import axios from 'axios';
import { API_BASE_URL } from './constants';
import { API } from './endpoints';
import { ROUTES } from './routes';
import { getToken, clearSession } from './auth';
import { clearAllEntityCache } from './api/cache';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  if (!config.headers.Authorization) {
    const token = getToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const NO_SESSION_EXPIRY_ON_401 = [
  API.auth.login,
  API.auth.verifyOtp,
  API.auth.changePassword,
  API.auth.forgotPassword,
  API.auth.resetPassword,
];

function isSessionEndpoint(url?: string): boolean {
  const u = url ?? '';
  return !NO_SESSION_EXPIRY_ON_401.some((path) => u.includes(path));
}

let sessionEnding = false;

function endSession(): void {
  if (sessionEnding || typeof window === 'undefined') return;
  sessionEnding = true;
  import('./clear-data')
    .then(({ clearData }) => clearData())
    .catch(() => {
      clearSession();
      clearAllEntityCache();
    })
    .finally(() => {
      if (!window.location.pathname.startsWith(ROUTES.signin)) {
        window.location.replace(ROUTES.signin);
      }
    });
}

api.interceptors.response.use(
  (res) => {
    const body = res.data;
    if (body && typeof body === 'object' && 'code' in body) {
      const code = Number(body.code);
      if (!Number.isNaN(code) && code >= 400) {
        if (code === 401 && isSessionEndpoint(res.config?.url)) endSession();
        return Promise.reject(new Error(body.message || 'Something went wrong'));
      }
    }
    return res;
  },
  (error) => {
    if (error.response?.status === 401 && isSessionEndpoint(error.config?.url)) {
      endSession();
    }
    return Promise.reject(error);
  }
);

export default api;