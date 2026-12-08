import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from './hooks/useAuth'
import Navbar from './components/Navbar'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import HistoriquePage from './pages/HistoriquePage'
import AdminPage from './pages/AdminPage'
import PassagesPage from './pages/PassagesPage'
import AnimationsPage from './pages/AnimationsPage'
import MesRuchesPage from './pages/MesRuchesPage'
import AnalyticsPage from './pages/AnalyticsPage'
import FacturationPage from './pages/FacturationPage'

function AdminOnly({ children }) {
  const { isAdmin } = useAuth()
  return isAdmin ? children : <Navigate to="/" replace />
}

function Home() {
  const { isBeekeeper, isAdmin } = useAuth()
  return <Navigate to={isBeekeeper && !isAdmin ? '/mes-ruches' : '/ruchers'} replace />
}

function AnimatedRoutes() {
  const location = useLocation()
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      >
        <Routes location={location}>
          <Route path="/" element={<Home />} />
          <Route path="/mes-ruches" element={<MesRuchesPage />} />
          <Route path="/ruchers" element={<DashboardPage />} />
          <Route path="/historique" element={<HistoriquePage />} />
          <Route path="/passages" element={<PassagesPage />} />
          <Route path="/animations" element={<AnimationsPage />} />
          <Route path="/facturation" element={<AdminOnly><FacturationPage /></AdminOnly>} />
          <Route path="/analytics" element={<AdminOnly><AnalyticsPage /></AdminOnly>} />
          <Route path="/admin" element={<AdminOnly><AdminPage /></AdminOnly>} />
          <Route path="*" element={<Home />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  )
}

export default function App() {
  const { session, loading } = useAuth()

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-ink-900/40 text-sm">Chargement…</div>
  }
  if (!session) return <LoginPage />

  return (
    <>
      <Navbar />
      {/* pb : laisse la place à la barre du bas sur mobile */}
      <div className="pb-24 md:pb-0 md:pl-60">
        <AnimatedRoutes />
      </div>
    </>
  )
}
