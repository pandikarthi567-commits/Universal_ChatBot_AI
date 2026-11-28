import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { loginUser, signupUser, verifyLoginOtp, googleLogin } from "../api/authApi";

import { refreshSession } from "../api/httpClient";

const STORAGE_KEY = "ucapi_auth";
const AuthContext = createContext(null);

function loadInitialAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!session || typeof session !== "object") return null;
    for (const key of ["company_name", "company_details", "company_location", "phone_number"]) delete session[key];
    return session;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(loadInitialAuth);
  const [reconnecting, setReconnecting] = useState(false);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setAuth(null);
    setReconnecting(false);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
    };
    const sync = () => {
      setAuth(loadInitialAuth());
      setReconnecting(false);
    };
    const retrying = () => setReconnecting(true);
    window.addEventListener("auth:reconnecting", retrying);
    window.addEventListener("auth:updated", sync);
    window.addEventListener("auth:unauthorized", handleUnauthorized);
    const syncTabs = event => {
      if (event.key === STORAGE_KEY || event.key === null) sync();
    };
    window.addEventListener("storage", syncTabs);
    return () => {
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
      window.removeEventListener("auth:updated", sync);
      window.removeEventListener("storage", syncTabs);
      window.removeEventListener("auth:reconnecting", retrying);
    };
  }, [logout]);

  useEffect(() => {
    if (!auth?.refresh_token) return;
    const lifetime = (Number(auth.expires_in_seconds) || 120) * 1000;
    const refreshAt = (auth.last_refreshed_at || 0) + lifetime - Math.min(10000, lifetime / 5);
    let timer;
    let active = true;
    let retryDelay = 2000;
    let renewing = false;

    async function renew() {
      if (renewing) return;
      renewing = true;
      window.clearTimeout(timer);
      try {
        await refreshSession();
      } catch {
        if (active) {
          timer = window.setTimeout(renew, retryDelay);
          retryDelay = Math.min(30000, retryDelay * 2);
        }
      } finally {
        renewing = false;
      }
    }

    function refreshIfDue() {
      if (document.visibilityState === "visible" && Date.now() >= refreshAt) renew();
    }

    timer = window.setTimeout(renew, Math.max(0, refreshAt - Date.now()));
    document.addEventListener("visibilitychange", refreshIfDue);
    window.addEventListener("online", refreshIfDue);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshIfDue);
      window.removeEventListener("online", refreshIfDue);
    };
  }, [auth?.refresh_token, auth?.last_refreshed_at, auth?.expires_in_seconds]);

  const completeLogin = (res, username) => {
    const session = {
      username: res.data.username || username,
      email: res.data.email || username,

      access_token: res.data.access_token,
      refresh_token: res.data.refresh_token,
      role: res.data.role,
      project_id: res.data.project_id,
      expires_in_seconds: res.data.expires_in_seconds || 120,
      expires_in_minutes: res.data.expires_in_minutes || 2,
      last_refreshed_at: Date.now(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    setAuth(session);
    return session;
  };

  const login = async (username,password) => completeLogin(await loginUser({username,password}),username);
  const loginOtp = async (email,code) => completeLogin(await verifyLoginOtp(email,code),email);

  const loginGoogle = async credential => completeLogin(await googleLogin(credential), "");

  const signup = async ({
    username,

    email,
    password,
  }) => {
    const res = await signupUser({
      username,

      email,
      password,
    });
    const session = {
      username: res.data.username || username,
      email: res.data.email || email,

      access_token: res.data.access_token,
      refresh_token: res.data.refresh_token,
      role: res.data.role,
      project_id: res.data.project_id,
      expires_in_seconds: res.data.expires_in_seconds || 120,
      expires_in_minutes: res.data.expires_in_minutes || 2,
      last_refreshed_at: Date.now(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    setAuth(session);
    return session;
  };

  return (
    <AuthContext.Provider
      value={{
        auth,
        isAuthenticated: Boolean(auth?.access_token),
        login,
        loginOtp,
        loginGoogle,
        signup,
        logout,
        performTokenRefresh: refreshSession,
        reconnecting,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
