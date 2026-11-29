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
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    // FastAPI 422: list of field errors
    return (detail as ValidationDetail[]).map((d) => `${d.loc.at(-1)}: ${d.msg}`).join(', ')
  }
  return fallback
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
  })
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = (body as { detail?: unknown } | null)?.detail
    throw new ApiError(response.status, messageFrom(detail, response.statusText))
  }
  return body as T
}
