import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useNotifications } from '../hooks/useNotifications'
import { BellIcon, AlertIcon, CalendarIcon, HexIcon, SparkleIcon, PencilIcon } from './icons'
import { disablePush, enablePush, isIOS, pushStatus } from '../lib/push'

const KIND_ICON = {
  visit_due: AlertIcon,
  visit_late: AlertIcon,
  visit_planned: CalendarIcon,
  hive_assigned: HexIcon,
  hive_unassigned: HexIcon,
  animation_new: SparkleIcon,
  animation_changed: SparkleIcon,
  animation_cancelled: SparkleIcon,
  hive_info: PencilIcon,
}
const URGENT = new Set(['visit_late', 'animation_cancelled', 'hive_unassigned'])

function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 1) return "à l'instant"
  if (m < 60) return `il y a ${m} min`
  const h = Math.round(m / 60)
  if (h < 24) return `il y a ${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'hier' : `il y a ${d} j`
}

function PushSetting() {
  const { user } = useAuth()
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    pushStatus().then(setStatus).catch(() => setStatus('unsupported'))
  }, [])

  if (!status || status === 'unconfigured') return null

  const toggle = async () => {
    setBusy(true)
    setError(null)
    try {
      if (status === 'on') await disablePush()
      else await enablePush(user.id)
      setStatus(await pushStatus())
    } catch (e) {
      setError(e.message || 'Impossible de modifier les notifications.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="border-t border-forest-100 bg-cream-50 px-4 py-3">
      {status === 'needs-install' && (
        <p className="text-xs text-ink-900/65">
          Pour recevoir les notifications sur iPhone : ouvre l'appli dans Safari, touche <strong>Partager</strong> puis{' '}
          <strong>« Sur l'écran d'accueil »</strong>, et rouvre-la depuis l'icône.
        </p>
      )}
      {status === 'unsupported' && <p className="text-xs text-ink-900/55">Les notifications téléphone ne sont pas disponibles sur ce navigateur.</p>}
      {status === 'denied' && (
        <p className="text-xs text-ink-900/65">
          Notifications bloquées sur cet appareil. Autorise-les dans les réglages {isIOS() ? "de l'iPhone" : 'du navigateur'}, puis reviens ici.
        </p>
      )}
      {(status === 'off' || status === 'on') && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-ink-900/65">
            {status === 'on' ? 'Notifications activées sur cet appareil.' : 'Reçois les alertes directement sur ton téléphone.'}
          </p>
          <button
            onClick={toggle}
            disabled={busy}
            className={`h-10 shrink-0 rounded-xl px-3 text-xs font-semibold transition disabled:opacity-50 ${
              status === 'on' ? 'border border-forest-100 bg-white text-ink-900/70' : 'bg-forest-800 text-white hover:bg-forest-700'
            }`}
          >
            {status === 'on' ? 'Désactiver' : 'Activer'}
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  )
}

export default function NotificationBell({ tone = 'dark', side = false }) {
  const { isBeekeeper } = useAuth()
  const { items, unread, markRead, markAllRead } = useNotifications(isBeekeeper)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ right: 12 })
  const btn = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // Pastille sur l'icône de l'appli installée (quand le navigateur le permet)
  useEffect(() => {
    if (!('setAppBadge' in navigator)) return
    if (unread > 0) navigator.setAppBadge(unread).catch(() => {})
    else navigator.clearAppBadge?.().catch(() => {})
  }, [unread])

  if (!isBeekeeper) return null

  const go = (n) => {
    markRead(n.id)
    setOpen(false)
    if (n.link) navigate(n.link)
  }

  return (
    <div className="relative">
      <button
        ref={btn}
        onClick={() => {
          if (btn.current) {
            const r = btn.current.getBoundingClientRect()
            setPos(side ? { left: r.right + 12, bottom: Math.max(12, window.innerHeight - r.bottom), top: 'auto' } : { right: Math.max(12, window.innerWidth - r.right) })
          }
          setOpen((o) => !o)
        }}
        className={`relative flex size-11 items-center justify-center rounded-xl transition ${tone === 'light' ? 'text-white hover:bg-white/10' : 'text-ink-900/65 hover:bg-white/70 hover:text-ink-900'}`}
        aria-label={unread ? `Notifications : ${unread} non lue${unread > 1 ? 's' : ''}` : 'Notifications'}
        aria-expanded={open}
      >
        <BellIcon className="h-5 w-5" />
        {unread > 0 && (
          <span className={`absolute right-1 top-1 flex min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-[18px] text-white ring-2 ${tone === 'light' ? 'ring-forest-800' : 'ring-white'}`}>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open &&
        createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            className={`fixed z-50 overflow-hidden rounded-3xl border border-forest-100 bg-white shadow-2xl ${side ? 'w-[24rem]' : 'inset-x-3 top-14 sm:inset-x-auto sm:w-[24rem]'}`}
            style={side || window.innerWidth >= 640 ? pos : undefined}
          >
            <div className="flex items-center justify-between px-4 py-3">
              <h2 className="text-base font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>
                Notifications
              </h2>
              {unread > 0 && (
                <button onClick={markAllRead} className="rounded-lg px-2 py-1 text-xs font-medium text-forest-700 hover:bg-forest-100">
                  Tout marquer comme lu
                </button>
              )}
            </div>
            <ul className="max-h-[55vh] divide-y divide-forest-100 overflow-y-auto border-t border-forest-100">
              {items.length === 0 && <li className="px-4 py-10 text-center text-sm text-ink-900/45">Rien de nouveau pour le moment 🐝</li>}
              {items.map((n) => {
                const Icon = KIND_ICON[n.kind] ?? BellIcon
                return (
                  <li key={n.id}>
                    <button onClick={() => go(n)} className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-cream-50 ${n.read_at ? '' : 'bg-honey-100/30'}`}>
                      <span className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full ${URGENT.has(n.kind) ? 'bg-red-50 text-red-600' : 'bg-forest-100 text-forest-800'}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={`truncate text-sm ${n.read_at ? 'font-medium text-ink-900/75' : 'font-semibold text-ink-900'}`}>{n.title}</span>
                          <span className="shrink-0 text-[11px] text-ink-900/40">{ago(n.created_at)}</span>
                        </span>
                        <span className="mt-0.5 block text-xs text-ink-900/60">{n.body}</span>
                      </span>
                      {!n.read_at && <span className="mt-2 size-2 shrink-0 rounded-full bg-red-600" aria-label="Non lue" />}
                    </button>
                  </li>
                )
              })}
            </ul>
            <PushSetting />
          </div>
        </>,
        document.body
      )}
    </div>
  )
}
