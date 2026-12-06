const API_BASE_URL = "/api";
const API_ORIGIN = import.meta.env.VITE_API_ORIGIN || "";
const AUTH_TOKEN_KEY = "gatherly_access_token";

export function resolveImageUrl(imageUrl) {
  if (!imageUrl) return "";
  return imageUrl.startsWith("/uploads/") ? `${API_ORIGIN}${imageUrl}` : imageUrl;
}

export function getAuthToken() {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setAuthToken(token) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
}

export function clearAuthToken() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
}

export async function apiRequest(path, { body, headers = {}, ...options } = {}) {
  const token = getAuthToken();
  const requestHeaders = new Headers(headers);
  const isFormData = body instanceof FormData;

  if (body !== undefined && !isFormData) requestHeaders.set("Content-Type", "application/json");
  if (token) requestHeaders.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: requestHeaders,
    body: body === undefined || isFormData ? body : JSON.stringify(body),
  });

  const responseText = await response.text();
  let responseBody = {};
  if (responseText) {
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      throw new Error("The API returned an invalid JSON response");
    }
  }
  if (!response.ok) {
    throw new Error(responseBody.error || `Request failed with status ${response.status}`);
  }

  return responseBody;
}
