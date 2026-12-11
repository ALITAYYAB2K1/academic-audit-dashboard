import type { LoginResponse } from "@/types/api";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ||
  "http://localhost:4000";

const LEGACY_TOKEN_KEY = "bu_qa_audit_token";

// In-memory short-lived access JWT (never persisted to localStorage)
let memoryAccessToken: string | null = null;
let inflightRefresh: Promise<LoginResponse | null> | null = null;

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export function getAccessToken(): string | null {
  return memoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  memoryAccessToken = token;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(LEGACY_TOKEN_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }
}

export async function refreshSession(): Promise<LoginResponse | null> {
  if (inflightRefresh) {
    return inflightRefresh;
  }

  inflightRefresh = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        setAccessToken(null);
        return null;
      }
      const data = (await res.json()) as LoginResponse;
      if (data?.accessToken) {
        setAccessToken(data.accessToken);
        return data;
      }
      setAccessToken(null);
      return null;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

function handleUnauthorized(skipRedirect?: boolean) {
  setAccessToken(null);
  if (
    !skipRedirect &&
    typeof window !== "undefined" &&
    window.location.pathname !== "/login"
  ) {
    window.location.replace("/login");
  }
}

function buildUrl(
  path: string,
  params?: Record<string, string | number | boolean | undefined | null>
): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalizedPath}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
  token?: string | null;
  skipAuthRedirect?: boolean;
  skipRefreshRetry?: boolean;
}

function isAuthEndpoint(path: string): boolean {
  return (
    path.includes("/api/auth/login") ||
    path.includes("/api/auth/refresh") ||
    path.includes("/api/auth/logout")
  );
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const {
    body,
    params,
    token,
    headers: customHeaders,
    skipAuthRedirect,
    skipRefreshRetry,
    ...rest
  } = options;

  const execute = async (bearerToken: string | null) => {
    const headers = new Headers(customHeaders);
    if (bearerToken) {
      headers.set("Authorization", `Bearer ${bearerToken}`);
    }

    let requestBody: BodyInit | undefined;
    if (body instanceof FormData) {
      requestBody = body;
    } else if (body !== undefined && body !== null) {
      if (!headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      requestBody = JSON.stringify(body);
    }

    return fetch(buildUrl(path, params), {
      ...rest,
      credentials: "include",
      headers,
      body: requestBody,
    });
  };

  const initialToken = token !== undefined ? token : getAccessToken();
  let response = await execute(initialToken);

  if (
    response.status === 401 &&
    !skipRefreshRetry &&
    !isAuthEndpoint(path)
  ) {
    const refreshed = await refreshSession();
    if (refreshed?.accessToken) {
      response = await execute(refreshed.accessToken);
    }
  }

  if (response.status === 401) {
    handleUnauthorized(skipAuthRedirect);
    let message = "Session expired. Please sign in again.";
    try {
      const errData = (await response.json()) as {
        message?: string | string[];
      };
      if (errData?.message) {
        message = Array.isArray(errData.message)
          ? errData.message.join(", ")
          : errData.message;
      }
    } catch {
      // Fallback message
    }
    throw new ApiError(message, 401);
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let details: unknown;
    try {
      const errData = (await response.json()) as {
        message?: string | string[];
        error?: string;
      };
      details = errData;
      if (errData?.message) {
        message = Array.isArray(errData.message)
          ? errData.message.join(", ")
          : errData.message;
      } else if (errData?.error) {
        message = errData.error;
      }
    } catch {
      // Fallback
    }
    throw new ApiError(message, response.status, details);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return (await response.json()) as T;
  }

  return (await response.text()) as unknown as T;
}

export async function apiDownloadBlob(
  path: string,
  fallbackFileName: string,
  options: Omit<ApiRequestOptions, "body"> = {}
): Promise<void> {
  const {
    params,
    token,
    headers: customHeaders,
    skipAuthRedirect,
    skipRefreshRetry,
    ...rest
  } = options;

  const execute = async (bearerToken: string | null) => {
    const headers = new Headers(customHeaders);
    if (bearerToken) {
      headers.set("Authorization", `Bearer ${bearerToken}`);
    }
    return fetch(buildUrl(path, params), {
      ...rest,
      credentials: "include",
      headers,
    });
  };

  const initialToken = token !== undefined ? token : getAccessToken();
  let response = await execute(initialToken);

  if (response.status === 401 && !skipRefreshRetry) {
    const refreshed = await refreshSession();
    if (refreshed?.accessToken) {
      response = await execute(refreshed.accessToken);
    }
  }

  if (response.status === 401) {
    handleUnauthorized(skipAuthRedirect);
    throw new ApiError("Session expired. Please sign in again.", 401);
  }

  if (!response.ok) {
    let message = `Download failed (${response.status})`;
    try {
      const errData = (await response.json()) as {
        message?: string | string[];
      };
      if (errData?.message) {
        message = Array.isArray(errData.message)
          ? errData.message.join(", ")
          : errData.message;
      }
    } catch {
      // Ignore parse error
    }
    throw new ApiError(message, response.status);
  }

  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition");
  let fileName = fallbackFileName;
  if (disposition) {
    const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";\n]+)"?/i);
    if (match?.[1]) {
      fileName = decodeURIComponent(match[1].replace(/"/g, ""));
    }
  }

  const blobUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = blobUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(blobUrl);
}
