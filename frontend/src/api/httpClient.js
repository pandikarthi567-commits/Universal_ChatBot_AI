import { beginRequest } from "./requestActivity";
const STORAGE_KEY = "ucapi_auth";
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(status, message, data = null, latencyMs = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    this.latencyMs = latencyMs;
  }
}

export function getStoredToken() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.access_token || null;
  } catch {
    return null;
  }
}

export function getStoredRefreshToken() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.refresh_token || null;
  } catch {
    return null;
  }
}

let pendingRefresh;

export function refreshSession() {
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) return Promise.resolve(null);
  if (pendingRefresh?.refreshToken === refreshToken) return pendingRefresh.promise;

  const request = { refreshToken };
  request.promise = rotateTokens(refreshToken).catch(error => {
    if (getStoredRefreshToken() === refreshToken) window.dispatchEvent(new Event("auth:reconnecting"));
    throw error;
  }).finally(() => {
    if (pendingRefresh === request) pendingRefresh = null;
  });
  pendingRefresh = request;
  return request.promise;
}

async function rotateTokens(refreshToken) {
  const response = await fetch(`${API_BASE}/api/auth/refresh`, {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (getStoredRefreshToken() !== refreshToken) return null;
  if (response.status === 401 || response.status === 403) {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event("auth:unauthorized"));
    return null;
  }
  if (!response.ok) throw new ApiError(response.status, "Session refresh temporarily unavailable");

  const data = await response.json();
  if (getStoredRefreshToken() !== refreshToken) return null;
  if (!data?.access_token) throw new ApiError(502, "Session refresh returned no access token");
  const current = JSON.parse(localStorage.getItem(STORAGE_KEY));
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    ...current,
    role: data.role ?? current.role,
    project_id: data.project_id === undefined ? current.project_id : data.project_id,
    access_token: data.access_token,
    refresh_token: data.refresh_token || refreshToken,
    expires_in_seconds: data.expires_in_seconds || current.expires_in_seconds || 120,
    last_refreshed_at: Date.now(),
  }));
  window.dispatchEvent(new Event("auth:updated"));
  return data.access_token;
}

export async function apiRequest(path, options = {}) {
  // Health polling and automatic refresh must never flash the workspace loader.
  // Streaming has its own in-chat progress indicator after response headers arrive.
  const silent = options.silent || path === "/health" || path === "/api/auth/refresh";
  const finish = silent ? () => {} : beginRequest();
  try {
    return await executeRequest(path, options);
  } finally {
    finish();
  }
}

async function executeRequest(path, options = {}) {
  const {
    method = "GET",
    body,
    headers = {},
    skipAuth = false,
    stream = false,
    binary = false,
    signal,
    _isRetry = false,
  } = options;

  const finalHeaders = {
    Accept: "application/json",
    ...headers,
  };

  if (body !== undefined && !(body instanceof FormData)) {
    finalHeaders["Content-Type"] = "application/json";
  }

  const token = skipAuth ? null : getStoredToken();
  if (token) finalHeaders["Authorization"] = `Bearer ${token}`;

  const startedAt = performance.now();
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    signal,
    headers: finalHeaders,
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
        ? body
        : JSON.stringify(body),
  });
  const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;

  if (response.status === 204) {
    return { data: null, status: 204, latencyMs };
  }

  if (binary && response.ok) return { data: await response.blob(), status: response.status, latencyMs };
  if (stream && response.ok) return { data: response.body, status: response.status, latencyMs };

  let parsed = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    parsed = await response.json().catch(() => null);
  } else {
    const text = await response.text().catch(() => "");
    parsed = text ? { detail: text } : null;
  }

  if (response.status === 401 && token && !_isRetry && getStoredRefreshToken()) {
    const currentToken = getStoredToken();
    const newToken = currentToken && currentToken !== token ? currentToken : await refreshSession();
    if (newToken) return executeRequest(path, { ...options, _isRetry: true });
  }

  if (!response.ok) {
    let msg = `Request failed with status ${response.status}`;
    if (parsed?.detail) {
      if (typeof parsed.detail === "string") {
        msg = parsed.detail;
      } else if (Array.isArray(parsed.detail)) {
        msg = parsed.detail
          .map((e) => `${e.loc?.slice(1).join(".") || "field"}: ${e.msg}`)
          .join("; ");
      }
    }
    throw new ApiError(response.status, msg, parsed, latencyMs);
  }

  return { data: parsed, status: response.status, latencyMs };
}
