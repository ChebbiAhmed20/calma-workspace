// Room and equipment API (backend/app/rooms/router.py). Shared by the rooms, details and search pages.
import { apiFetch } from './api'

export type Equipment = { id: number; name: string }

export type Salle = {
  id: number
  name: string
  type: string
  capacity: number
  hourly_rate: string // decimals come back as strings, e.g. "15.50"
  daily_rate: string
  photo_url: string | null // uploaded photo's address; null: the app shows a placeholder
  equipment: Equipment[]
}

/** Body of POST/PUT /salles; rates stay strings so no float rounding happens. */
export type SalleInput = {
  name: string
  type: string
  capacity: number
  hourly_rate: string
  daily_rate: string
  equipment_ids: number[]
}

/** One room's blocked time on a day (reservation + buffer is applied by the backend checks). */
export type BusySlot = { salle_id: number; start_time: string; end_time: string } // HH:MM:SS

/** GET /salles/creneaux: every room's taken slots on one day, plus the opening hours. */
export type DaySlots = {
  date: string
  opening_time: string
  closing_time: string
  buffer_minutes: number
  busy: BusySlot[]
}

export type AvailabilityQuery = {
  date: string // YYYY-MM-DD
  start_time: string // HH:MM
  end_time: string
  nb_people: number
  type?: string | null
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

export const roomsApi = {
  list: () => apiFetch<Salle[]>('/salles'),
  get: (id: number) => apiFetch<Salle>(`/salles/${id}`),
  create: (data: SalleInput) => apiFetch<Salle>('/salles', json('POST', data)),
  update: (id: number, data: SalleInput) => apiFetch<Salle>(`/salles/${id}`, json('PUT', data)),
  remove: (id: number) => apiFetch<null>(`/salles/${id}`, { method: 'DELETE' }),
  /** Replaces the room's photo (JPEG, PNG or WebP, 5 MB at most). */
  uploadPhoto: (id: number, file: File) => {
    const body = new FormData()
    body.append('photo', file)
    return apiFetch<Salle>(`/salles/${id}/photo`, { method: 'POST', body })
  },
  removePhoto: (id: number) => apiFetch<Salle>(`/salles/${id}/photo`, { method: 'DELETE' }),
  slots: (date: string) => apiFetch<DaySlots>(`/salles/creneaux?${new URLSearchParams({ date })}`),
  available: ({ type, nb_people, ...rest }: AvailabilityQuery) => {
    const query = new URLSearchParams({ ...rest, nb_people: String(nb_people) })
    if (type) query.set('type', type)
    return apiFetch<Salle[]>(`/salles/available?${query}`)
  },
}

export const equipmentApi = {
  list: () => apiFetch<Equipment[]>('/equipment'),
  create: (name: string) => apiFetch<Equipment>('/equipment', json('POST', { name })),
  remove: (id: number) => apiFetch<null>(`/equipment/${id}`, { method: 'DELETE' }),
}

/** What the backend accepts for a room photo (app/rooms/photos.py). */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024

// Mirrors the backend defaults (OPENING_TIME / CLOSING_TIME): no endpoint serves them yet.
export const OPENING_HOUR = 8
export const CLOSING_HOUR = 20
export const OPENING_TIME = `${String(OPENING_HOUR).padStart(2, '0')}:00`
export const CLOSING_TIME = `${CLOSING_HOUR}:00`
