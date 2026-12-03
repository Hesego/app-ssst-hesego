import type { ApiErrorBody, LoginResponse } from '@hesego/shared';

/**
 * Same-origin API client. The access token lives only in memory; the session is kept by the
 * httpOnly refresh cookie (path /api/auth). A 401 triggers one silent refresh and a retry.
 */

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors?: Record<string, string[]>,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const SIN_CONEXION =
  'No pudimos conectarnos con el servidor. Revisa tu conexión a internet e intenta de nuevo.';

let accessToken: string | null = null;
let refreshing: Promise<LoginResponse | null> | null = null;
let onSessionChange: ((session: LoginResponse | null) => void) | null = null;

export function setSessionListener(listener: typeof onSessionChange): void {
  onSessionChange = listener;
}

function setSession(session: LoginResponse | null): void {
  accessToken = session?.accessToken ?? null;
  onSessionChange?.(session);
}

async function toApiError(response: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> = {};
  try {
    body = (await response.json()) as ApiErrorBody;
  } catch {
    // Non-JSON error (e.g. proxy page).
  }
  return new ApiError(
    response.status,
    body.message ??
      'Ocurrió un error inesperado. Intenta de nuevo y, si se repite, avisa al administrador.',
    body.errors,
    body.code,
  );
}

/** Renews the session from the refresh cookie. Concurrent callers share one request. */
export function refreshSession(): Promise<LoginResponse | null> {
  refreshing ??= (async () => {
    try {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (!response.ok) {
        setSession(null);
        return null;
      }
      const session = (await response.json()) as LoginResponse;
      setSession(session);
      return session;
    } catch {
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** POSTs to an endpoint that starts a session (login or account activation) and keeps it. */
async function iniciarSesion(path: string, body: unknown): Promise<LoginResponse> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, SIN_CONEXION);
  }
  if (!response.ok) throw await toApiError(response);
  const session = (await response.json()) as LoginResponse;
  setSession(session);
  return session;
}

export function login(email: string, password: string): Promise<LoginResponse> {
  return iniciarSesion('/auth/login', { email, password });
}

/** The invited person sets their password with the link token; they are signed in right away. */
export function activarCuenta(token: string, password: string): Promise<LoginResponse> {
  return iniciarSesion('/auth/activar', { token, password });
}

export async function logout(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  } finally {
    setSession(null);
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  formData?: FormData;
}

export async function api<T>(path: string, options: RequestOptions = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      headers,
      body:
        options.formData ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
    });
  } catch {
    throw new ApiError(0, SIN_CONEXION);
  }

  if (response.status === 401 && retry) {
    const session = await refreshSession();
    if (session) return api<T>(path, options, false);
  }
  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Downloads a file from the API (with the session token) and saves it with the given name. */
export async function descargar(path: string, nombreArchivo: string, retry = true): Promise<void> {
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { credentials: 'same-origin', headers });
  } catch {
    throw new ApiError(0, SIN_CONEXION);
  }
  if (response.status === 401 && retry) {
    const session = await refreshSession();
    if (session) return descargar(path, nombreArchivo, false);
  }
  if (!response.ok) throw await toApiError(response);
  const url = URL.createObjectURL(await response.blob());
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** First message for a field from an ApiError (form validation). */
export function errorDeCampo(error: unknown, campo: string): string | undefined {
  return error instanceof ApiError ? error.errors?.[campo]?.[0] : undefined;
}
