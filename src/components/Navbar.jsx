import { Link, NavLink as RRLink, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import NotificationBell from './NotificationBell'
import izigreenLogo from '../assets/izigreen-logo.png'
import { HomeIcon, HexIcon, CalendarIcon, SparkleIcon, ChartIcon, ShieldIcon, LogoutIcon } from './icons'

/** Onglets selon le rôle. Même liste pour la barre du haut (desktop) et du bas (mobile). */
export function useTabs() {
  const { isAdmin, isBeekeeper } = useAuth()
  const tabs = []
  if (isBeekeeper) tabs.push({ to: '/mes-ruches', label: 'Mes ruches', icon: HomeIcon })
  tabs.push({ to: '/ruchers', label: 'Ruchers', icon: HexIcon })
  tabs.push({ to: '/passages', label: 'Passages', icon: CalendarIcon })
  tabs.push({ to: '/animations', label: 'Animations', icon: SparkleIcon })
  if (isAdmin) {
    tabs.push({ to: '/analytics', label: 'Analytics', icon: ChartIcon })
    tabs.push({ to: '/admin', label: 'Admin', icon: ShieldIcon })
  }
  return tabs
}

function TopLink({ to, label, icon: Icon }) {
  const { pathname } = useLocation()
  const active = pathname === to || (to === '/ruchers' && pathname === '/historique')
  return (
    <Link to={to} className="relative">
      <span
        className={`relative z-10 flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium transition-colors ${
          active ? 'text-white' : 'text-ink-900/60 hover:text-ink-900'
        }`}
      >
        <Icon className="w-4 h-4" />
        {label}
      </span>
      {active && (
        <motion.span
          layoutId="nav-active-pill"
          className="absolute inset-0 rounded-xl bg-forest-800"
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        />
      )}
    </Link>
  )
}

export default function Navbar() {
  const { signOut, isAdmin } = useAuth()
  const tabs = useTabs()

  return (
    <>
      <header
        className="sticky top-0 z-30 w-full"
        style={{
          background: 'color-mix(in srgb, white 70%, transparent)',
          backdropFilter: 'blur(20px) saturate(160%)',
          WebkitBackdropFilter: 'blur(20px) saturate(160%)',
          borderBottom: '1px solid color-mix(in srgb, white 50%, var(--color-forest-100))',
        }}
      >
        <nav className="mx-auto max-w-6xl flex items-center gap-1 px-4 py-2.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2 pr-2 shrink-0">
            <img src={izigreenLogo} alt="izigreen" className="h-5 w-auto" />
          </Link>
          <span className="hidden md:block w-px h-5 bg-forest-800/10 mx-1 shrink-0" />
          <div className="hidden md:flex items-center gap-1">
            {tabs.map((t) => (
              <TopLink key={t.to} {...t} />
            ))}
          </div>
          <div className="ml-auto flex items-center gap-1 shrink-0">
            <NotificationBell />
            <span className="hidden sm:inline-flex rounded-full bg-forest-100 px-2.5 py-0.5 text-[11px] font-semibold text-forest-800">
              {isAdmin ? 'Admin' : 'Apiculteur'}
            </span>
            <button
              onClick={signOut}
              className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium text-ink-900/60 hover:text-ink-900 hover:bg-white/60 transition-colors"
              aria-label="Se déconnecter"
            >
              <LogoutIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Se déconnecter</span>
            </button>
          </div>
        </nav>
      </header>

      {/* Barre du bas : mobile uniquement, accessible au pouce */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-forest-100 bg-white/95 backdrop-blur"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Navigation principale"
      >
        <ul className="flex">
          {tabs.map(({ to, label, icon: Icon }) => (
            <li key={to} className="flex-1 min-w-0">
              <RRLink
                to={to}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium ${
                    isActive ? 'text-forest-800' : 'text-ink-900/45'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`rounded-full px-3 py-1 ${isActive ? 'bg-forest-100' : ''}`}>
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="truncate max-w-full px-0.5">{label}</span>
                  </>
                )}
              </RRLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}
