const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem("ruta_uno_token");

  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && !endpoint.includes("/auth/login")) {
    localStorage.removeItem("ruta_uno_token");
    localStorage.removeItem("ruta_uno_usuario");
    window.location.href = "/login";
    throw new Error(data.error || "Sesión expirada");
  }

  if (!res.ok) {
    throw new Error(data.error || `Error ${res.status}`);
  }

  return data;
}
