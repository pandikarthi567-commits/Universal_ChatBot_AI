import { apiRequest } from "./httpClient";

export function registerAdmin({ username, email, password }) {
  return apiRequest("/api/auth/register", {
    method: "POST",
    body: {
      username,
      email: email?.trim() ? email.trim() : null,
      password,
    },
  });
}

export function loginUser({ username, password }) {
  return apiRequest("/api/auth/login", {
    method: "POST",
    body: { username, password },
    skipAuth: true,
  });
}

export function signupUser({
  username,

  email,
  password,
}) {
  return apiRequest("/api/auth/signup", {
    method: "POST",
    body: {
      username: username?.trim(),

      email: email.trim(),
      password,
    },
    skipAuth: true,
  });
}

export function refreshAuthToken(refreshToken) {
  return apiRequest("/api/auth/refresh", {
    method: "POST",
    body: { refresh_token: refreshToken },
    skipAuth: true,
  });
}

export const requestLoginOtp = email => apiRequest("/api/auth/otp/request", {method:"POST",body:{email},skipAuth:true});
export const verifyLoginOtp = (email,code) => apiRequest("/api/auth/otp/verify", {method:"POST",body:{email,code},skipAuth:true});

export const googleConfig = () => apiRequest("/api/auth/google/config", {skipAuth:true});
export const googleLogin = credential => apiRequest("/api/auth/google", {method:"POST",body:{credential},skipAuth:true});
