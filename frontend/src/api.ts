/** Thin fetch wrapper for the FastAPI backend. Errors come back as {"detail": ...}. */

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

type ValidationDetail = { loc: (string | number)[]; msg: string }

function messageFrom(detail: unknown, fallback: string): string {
  if (typeof detail === 'string') return detail // business errors: already French
  if (Array.isArray(detail)) {
    // FastAPI 422 (malformed request); forms validate first, so this is rare.
    const fields = (detail as ValidationDetail[]).map((d) => d.loc.at(-1)).join(', ')
    return `Données invalides (${fields}).`
  }
  return fallback
}

/** A readable French message for any error thrown by apiFetch. */
export function errorMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : 'Une erreur inattendue est survenue.'
}

// sessionStorage: the login ends when the tab is closed (CW-7 decision).
const TOKEN_KEY = 'calma.token'

export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (token: string) => sessionStorage.setItem(TOKEN_KEY, token),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
}

/** Fired when a logged-in request gets 401 (token expired); AuthProvider logs the user out. */
export const SESSION_EXPIRED_EVENT = 'calma:session-expired'

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = tokenStore.get()
  let response: Response
  try {
    response = await fetch(`/api/v1${path}`, {
      ...init,
      headers: {
        // A FormData body (file upload) gets its multipart type from the browser.
        ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    })
  } catch {
    throw new ApiError(0, 'Impossible de joindre le serveur. Vérifiez votre connexion.')
  }
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && token) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    const detail = (body as { detail?: unknown } | null)?.detail
    throw new ApiError(response.status, messageFrom(detail, response.statusText))
  }
  return body as T
}
