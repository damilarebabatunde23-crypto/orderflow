import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import type { ApiErrorEnvelope } from "@/types/api";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api/v1";

export const STORAGE_KEYS = {
  ACCESS: "orderflow_ng_access",
  REFRESH: "orderflow_ng_refresh",
  BUSINESS_ID: "orderflow_ng_business_id",
  THEME: "orderflow_ng_theme",
} as const;

export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem(STORAGE_KEYS.ACCESS);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const businessId = localStorage.getItem(STORAGE_KEYS.BUSINESS_ID);
  if (businessId) {
    config.headers["X-Business-ID"] = businessId;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

async function rotateTokens(): Promise<string | null> {
  const refresh = localStorage.getItem(STORAGE_KEYS.REFRESH);
  if (!refresh) return null;
  try {
    const { data } = await axios.post<{ access: string; refresh?: string }>(
      `${API_BASE}/auth/refresh/`,
      { refresh }
    );
    localStorage.setItem(STORAGE_KEYS.ACCESS, data.access);
    if (data.refresh) {
      localStorage.setItem(STORAGE_KEYS.REFRESH, data.refresh);
    }
    return data.access;
  } catch {
    localStorage.removeItem(STORAGE_KEYS.ACCESS);
    localStorage.removeItem(STORAGE_KEYS.REFRESH);
    return null;
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorEnvelope>) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const isAuthRoute =
      original?.url?.includes("/auth/login/") ||
      original?.url?.includes("/auth/register/") ||
      original?.url?.includes("/auth/refresh/");

    if (error.response?.status === 401 && original && !original._retry && !isAuthRoute) {
      original._retry = true;
      if (!refreshPromise) {
        refreshPromise = rotateTokens().finally(() => {
          refreshPromise = null;
        });
      }
      const nextAccess = await refreshPromise;
      if (nextAccess) {
        original.headers.Authorization = `Bearer ${nextAccess}`;
        return apiClient(original);
      }
    }
    return Promise.reject(error);
  }
);

export function extractApiError(err: unknown, fallback = "Something went wrong."): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as ApiErrorEnvelope | undefined;
    if (data?.error?.message) return data.error.message;
    if (data?.detail) return data.detail;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
