const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ||
  "http://localhost:4000";

export const AUTH_TOKEN_KEY = "bu_qa_audit_token";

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

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

function handleUnauthorized(skipRedirect?: boolean) {
  setStoredToken(null);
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
    ...rest
  } = options;

  const authToken = token !== undefined ? token : getStoredToken();
  const headers = new Headers(customHeaders);

  if (authToken) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }

  let requestBody: BodyInit | undefined;
  if (body instanceof FormData) {
    // Do NOT set Content-Type manually so browser injects multipart boundary
    requestBody = body;
  } else if (body !== undefined && body !== null) {
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    requestBody = JSON.stringify(body);
  }

  const response = await fetch(buildUrl(path, params), {
    ...rest,
    headers,
    body: requestBody,
  });

  if (response.status === 401) {
    handleUnauthorized(skipAuthRedirect);
    let message = "Session expired. Please sign in again.";
    try {
      const errData = (await response.json()) as { message?: string | string[] };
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
  const { params, token, headers: customHeaders, skipAuthRedirect, ...rest } =
    options;

  const authToken = token !== undefined ? token : getStoredToken();
  const headers = new Headers(customHeaders);
  if (authToken) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }

  const response = await fetch(buildUrl(path, params), {
    ...rest,
    headers,
  });

  if (response.status === 401) {
    handleUnauthorized(skipAuthRedirect);
    throw new ApiError("Session expired. Please sign in again.", 401);
  }

  if (!response.ok) {
    let message = `Download failed (${response.status})`;
    try {
      const errData = (await response.json()) as { message?: string | string[] };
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
