import { useState } from 'react'
import { Link, NavLink as RRLink, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import NotificationBell from './NotificationBell'
import { HoneycombPattern } from './Hero'
import logoWhite from '../assets/izigreen-logo-white.png'
import { HomeIcon, HexIcon, CalendarIcon, SparkleIcon, ChartIcon, ShieldIcon, LogoutIcon, EuroIcon, MoreIcon } from './icons'

/** Onglets selon le rôle. Même liste pour le menu latéral (desktop) et la barre du bas (mobile). */
export function useTabs() {
  const { isAdmin, isBeekeeper } = useAuth()
  const tabs = []
  if (isBeekeeper) tabs.push({ to: '/mes-ruches', label: 'Mes ruches', icon: HomeIcon })
  tabs.push({ to: '/ruchers', label: 'Ruchers', icon: HexIcon })
  tabs.push({ to: '/passages', label: 'Passages', icon: CalendarIcon })
  tabs.push({ to: '/animations', label: 'Animations', icon: SparkleIcon })
  if (isAdmin) {
    tabs.push({ to: '/facturation', label: 'Facturation', icon: EuroIcon })
    tabs.push({ to: '/analytics', label: 'Analytics', icon: ChartIcon })
    tabs.push({ to: '/admin', label: 'Admin', icon: ShieldIcon })
  }
  return tabs
}

function SideLink({ to, label, icon: Icon }) {
  const { pathname } = useLocation()
  const active = pathname === to || (to === '/ruchers' && pathname === '/historique')
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`flex h-11 items-center gap-3 rounded-2xl px-3.5 text-[15px] transition-colors ${
        active ? 'bg-white/16 font-bold text-white' : 'font-semibold text-white/85 hover:bg-white/10 hover:text-white'
      }`}
    >
      <Icon className="h-5 w-5" />
      {label}
    </Link>
  )
}

export default function Navbar() {
  const { signOut, isAdmin, user } = useAuth()
  const tabs = useTabs()
  const { pathname } = useLocation()
  const [more, setMore] = useState(false)
  // Mobile : 5 onglets au maximum. Pour un admin, Analytics et Admin passent sous « Plus ».
  const extras = isAdmin ? tabs.filter((t) => t.to === '/analytics' || t.to === '/admin') : []
  const mobileTabs = isAdmin ? tabs.filter((t) => t.to !== '/analytics' && t.to !== '/admin') : tabs
  const moreActive = extras.some((t) => t.to === pathname)
  const initial = (user?.email || '?').charAt(0).toUpperCase()

  return (
    <>
      {/* Menu latéral : ordinateur */}
      <aside className="hero-bg fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-hidden text-white md:flex">
        <HoneycombPattern />
        <div className="relative flex h-full flex-col px-4 py-6">
          <div className="flex items-center justify-between">
            <Link to="/" className="px-1.5"><img src={logoWhite} alt="izigreen" className="h-7 w-auto" /></Link>
            <NotificationBell tone="light" side />
          </div>
          <nav className="mt-8 flex flex-col gap-1" aria-label="Navigation principale">
            {tabs.map((t) => <SideLink key={t.to} {...t} />)}
          </nav>
          <div className="mt-auto flex items-center gap-2 rounded-2xl bg-white/12 p-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-forest-800">{initial}</span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[13px] font-bold">{user?.email}</p>
              <p className="text-xs text-white/85">{isAdmin ? 'Administrateur' : 'Apiculteur'}</p>
            </div>
            <button onClick={signOut} aria-label="Se déconnecter" className="flex size-11 items-center justify-center rounded-xl hover:bg-white/10">
              <LogoutIcon className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>
      </aside>

      {/* Barre du haut : mobile */}
      <header className="hero-bg sticky top-0 z-30 flex h-14 items-center justify-between px-4 text-white md:hidden">
        <Link to="/"><img src={logoWhite} alt="izigreen" className="h-6 w-auto" /></Link>
        <div className="-mr-2 flex items-center">
          <NotificationBell tone="light" />
          <button onClick={signOut} aria-label="Se déconnecter" className="flex size-11 items-center justify-center rounded-xl">
            <LogoutIcon className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Barre du bas : mobile, accessible au pouce */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#dce8e2] bg-white md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Navigation principale"
      >
        <ul className="flex px-1.5 py-1.5">
          {mobileTabs.map(({ to, label, icon: Icon }) => (
            <li key={to} className="relative min-w-0 flex-1 px-0.5 after:absolute after:right-0 after:top-3 after:bottom-3 after:w-px after:bg-[#e3ece7] last:after:hidden">
              <RRLink to={to} className={({ isActive }) => `flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] transition-colors ${isActive ? 'bg-forest-100 font-bold text-forest-800' : 'font-medium text-ink-900/60'}`}>
                <Icon className="h-[22px] w-[22px]" />
                <span className="max-w-full truncate px-0.5">{label}</span>
              </RRLink>
            </li>
          ))}
          {extras.length > 0 && (
            <li className="relative min-w-0 flex-1 px-0.5">
              <button
                type="button"
                aria-expanded={more}
                onClick={() => setMore((m) => !m)}
                className={`flex min-h-[52px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] transition-colors ${moreActive || more ? 'bg-forest-100 font-bold text-forest-800' : 'font-medium text-ink-900/60'}`}
              >
                <MoreIcon className="h-[22px] w-[22px]" />
                <span>Plus</span>
              </button>
            </li>
          )}
        </ul>
      </nav>

      {more && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={() => setMore(false)}>
          <div
            className="absolute inset-x-3 rounded-3xl border border-[#dce8e2] bg-white p-2 shadow-2xl"
            style={{ bottom: 'calc(env(safe-area-inset-bottom) + 76px)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {extras.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} onClick={() => setMore(false)} className={`flex h-14 items-center gap-3 rounded-2xl px-4 text-base font-semibold ${pathname === to ? 'bg-forest-100 text-forest-800' : 'text-ink-900 hover:bg-cream-50'}`}>
                <Icon className="h-5 w-5" /> {label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
