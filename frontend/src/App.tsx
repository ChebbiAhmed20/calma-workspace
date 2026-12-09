import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, RequireAuth, RoleHome } from './auth'
import { AppLayout } from './components/AppLayout'
import { Login } from './pages/auth/Login'
import { Register } from './pages/auth/Register'
import { VerifyEmail } from './pages/auth/VerifyEmail'
import { DashboardPage } from './pages/dashboard/DashboardPage'
import { ExplorePage } from './pages/explore/ExplorePage'
import { NotFound } from './pages/NotFound'
import { PaymentsPage } from './pages/payments/PaymentsPage'
import { PlanningPage } from './pages/planning/PlanningPage'
import { ReceiptPage } from './pages/payments/ReceiptPage'
import { MyReservationsPage } from './pages/reservations/MyReservationsPage'
import { RoomPage } from './pages/rooms/RoomPage'
import { RoomsPage } from './pages/rooms/RoomsPage'

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verifier" element={<VerifyEmail />} />

        {/* Everything below needs a login and shares the top bar layout. */}
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route path="/" element={<RoleHome />} />
          {/* Old address of the search page. */}
          <Route path="/recherche" element={<Navigate to="/explorer" replace />} />
          <Route path="/explorer" element={<ExplorePage />} />
          <Route path="/salles/:id" element={<RoomPage />} />
          {/* Old address of the agents' placeholder page. */}
          <Route path="/espace" element={<Navigate to="/" replace />} />
          <Route
            path="/planning"
            element={
              <RequireAuth role="TRACKING_AGENT">
                <PlanningPage />
              </RequireAuth>
            }
          />
          <Route
            path="/mes-reservations"
            element={
              <RequireAuth role="CLIENT">
                <MyReservationsPage />
              </RequireAuth>
            }
          />
          <Route
            path="/tableau-de-bord"
            element={
              <RequireAuth role="MANAGER">
                <DashboardPage />
              </RequireAuth>
            }
          />
          <Route
            path="/salles"
            element={
              <RequireAuth role="MANAGER">
                <RoomsPage />
              </RequireAuth>
            }
          />
          <Route
            path="/paiements"
            element={
              <RequireAuth role="PAYMENT_AGENT">
                <PaymentsPage />
              </RequireAuth>
            }
          />
          <Route
            path="/paiements/:id/recu"
            element={
              <RequireAuth role="PAYMENT_AGENT">
                <ReceiptPage />
              </RequireAuth>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
