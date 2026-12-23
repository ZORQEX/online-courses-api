import { API_URL } from "./config.js";
import { endSession, getToken } from "./session.js";

export class ApiError extends Error {
  constructor(status, message, details = [], code = null) {
    super(message);
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

export const assetUrl = (path) => (path ? API_URL + path : "images/covers/default.svg");

async function request(method, path, { body, form } = {}) {
  const headers = {};
  const token = getToken();

  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method,
      headers,
      body: form ?? (body === undefined ? undefined : JSON.stringify(body))
    });
  } catch {
    throw new ApiError(0, "Нет связи с сервером. Проверьте подключение и повторите.");
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const error = new ApiError(
      response.status,
      payload?.error?.message ?? `Ошибка сервера (${response.status})`,
      payload?.error?.details,
      payload?.error?.code
    );

    // Токен просрочен или недействителен: завершаем сеанс и ведём на страницу входа.
    if (response.status === 401 && token) {
      endSession();
      const next = encodeURIComponent(window.location.hash.slice(1) || "/");
      window.location.hash = `#/login?reason=expired&next=${next}`;
    }

    throw error;
  }

  return payload;
}

export const api = {
  get: (path) => request("GET", path),
  post: (path, body) => request("POST", path, { body }),
  put: (path, body) => request("PUT", path, { body }),
  patch: (path, body) => request("PATCH", path, { body }),
  delete: (path) => request("DELETE", path),
  upload(path, file) {
    const form = new FormData();
    form.append("image", file);
    return request("POST", path, { form });
  }
};

let configRequest;

// Открытые настройки сервера: тестовые карты и адрес локальной почты.
export function getConfig() {
  configRequest ??= api.get("/config").then(
    ({ data }) => data,
    (error) => {
      configRequest = undefined;
      throw error;
    }
  );
  return configRequest;
}
