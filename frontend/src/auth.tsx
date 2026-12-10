import { Center, Loader } from '@mantine/core'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { apiFetch, SESSION_EXPIRED_EVENT, tokenStore } from './api'

export type User = {
  id: number
  first_name: string
  last_name: string
  email: string
  phone: string | null
  role: string
  profil: string | null
}

type TokenResponse = { access_token: string; token_type: 'bearer'; user: User }

type Auth = {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  /** Confirms the emailed 6-digit code; the backend then logs the user in. */
  verifyEmail: (email: string, code: string) => Promise<void>
  logout: () => void
}

/** Where a logged-in user lands: "/" sends each role to its own home page. */
export const HOME = '/'

/** Each role's first page. */
// oxlint-disable-next-line react/only-export-components -- routing helper lives next to the auth state
export function homeFor(role: string): string {
  if (role === 'CLIENT') return '/explorer'
  if (role === 'MANAGER') return '/tableau-de-bord'
  if (role === 'PAYMENT_AGENT') return '/paiements'
  return '/planning' // TRACKING_AGENT
}

const AuthContext = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  // A stored token must be checked with /auth/me before we know who is logged in.
  const [loading, setLoading] = useState(() => tokenStore.get() !== null)

  useEffect(() => {
    if (!tokenStore.get()) return
    apiFetch<User>('/auth/me')
      .then(setUser)
      .catch(() => tokenStore.clear()) // expired or invalid: back to logged out
      .finally(() => setLoading(false))
  }, [])

  // Token expired while using the app: drop it; RequireAuth then sends the user to /login.
  useEffect(() => {
    const expire = () => {
      tokenStore.clear()
      setUser(null)
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, expire)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expire)
  }, [])

  async function startSession(path: string, body: object) {
    const data = await apiFetch<TokenResponse>(path, { method: 'POST', body: JSON.stringify(body) })
    tokenStore.set(data.access_token)
    setUser(data.user)
  }

  const login = (email: string, password: string) => startSession('/auth/login', { email, password })
  const verifyEmail = (email: string, code: string) =>
    startSession('/auth/verify-email', { email, code })

  function logout() {
    tokenStore.clear()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, verifyEmail, logout }}>{children}</AuthContext.Provider>
  )
}

// oxlint-disable-next-line react/only-export-components -- hook lives next to its provider
export function useAuth(): Auth {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>')
  return auth
}

/**
 * Shows children only to a logged-in user; with `role`, only to that role (others go home).
 * The backend checks the role again on every request; this only keeps the UI honest.
 */
export function RequireAuth({ children, role }: { children: ReactNode; role?: string }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <Center h="100vh">
        <Loader size="sm" aria-label="Chargement" />
      </Center>
    )
  }
  // Remember the page so login can bring the user back to it.
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return role && user.role !== role ? <Navigate to={homeFor(user.role)} replace /> : children
}

/** The "/" page: sends a logged-in user to their role's home. */
export function RoleHome() {
  const { user } = useAuth()
  return user ? <Navigate to={homeFor(user.role)} replace /> : <Navigate to="/login" replace />
}
