import { useMemo, useState } from 'react'
import AvailabilityCalendar, { SlotToggles } from './AvailabilityCalendar'
import { SLOTS } from '../hooks/useAvailabilities'
import { localISODate } from '../lib/hives'

/** Vue apiculteur : il coche ses disponibilités. */
export function MyAvailability({ beekeeperId, rows, setSlots }) {
  const [day, setDay] = useState(null)
  const [error, setError] = useState(null)
  const mine = useMemo(() => new Set(rows.filter((r) => r.beekeeperId === beekeeperId).map((r) => `${r.day}|${r.slot}`)), [rows, beekeeperId])
  const upcoming = useMemo(() => [...mine].filter((k) => k.split('|')[0] >= localISODate()).length, [mine])

  const toggle = async (slotIds, on) => {
    setError(null)
    try {
      await setSlots(beekeeperId, slotIds.map((slot) => ({ day, slot })), on)
    } catch {
      setError("Enregistrement impossible, réessaie.")
    }
  }

  return (
    <section className="glass-card min-w-0 rounded-3xl p-4 sm:p-6">
      <h2 className="text-lg font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>
        Mes disponibilités
      </h2>
      <p className="mt-1 text-sm text-ink-900/60">
        Indique un maximum de dates et de demi-journées : plus tu en proposes, plus il est facile de trouver un créneau qui arrange tout le monde.
      </p>
      <div className="mt-4">
        <AvailabilityCalendar
          selected={day}
          onSelect={setDay}
          slotsOf={(d) => ({ matin: mine.has(`${d}|matin`) ? 1 : 0, apres_midi: mine.has(`${d}|apres_midi`) ? 1 : 0 })}
        />
        {day ? (
          <SlotToggles day={day} isOn={(slot) => mine.has(`${day}|${slot}`)} onToggle={toggle} />
        ) : (
          <p className="mt-4 rounded-2xl bg-cream-50 px-4 py-3 text-sm text-ink-900/55">Touche un jour pour choisir matin, après-midi, ou les deux.</p>
        )}
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        <p className="mt-3 text-xs text-ink-900/45">
          {upcoming} demi-journée{upcoming > 1 ? 's' : ''} proposée{upcoming > 1 ? 's' : ''} à venir.
        </p>
      </div>
    </section>
  )
}

/** Vue admin : qui est disponible quand, pour caler une animation. */
export function TeamAvailability({ beekeepers, rows }) {
  const [day, setDay] = useState(null)
  // seuls les apiculteurs qui ont donné au moins une dispo comptent dans le « tout le monde »
  const active = useMemo(() => beekeepers.filter((b) => rows.some((r) => r.beekeeperId === b.id)), [beekeepers, rows])
  const byKey = useMemo(() => {
    const m = new Map()
    for (const r of rows) {
      const k = `${r.day}|${r.slot}`
      m.set(k, [...(m.get(k) ?? []), r.beekeeperId])
    }
    return m
  }, [rows])
  const nameOf = (id) => beekeepers.find((b) => b.id === id)?.name ?? '—'
  const count = (d, slot) => byKey.get(`${d}|${slot}`)?.length ?? 0

  // créneaux où tous les apiculteurs ayant répondu sont disponibles
  const common = useMemo(() => {
    if (active.length < 2) return []
    const out = []
    for (const [k, ids] of byKey) {
      const [d, slot] = k.split('|')
      if (d >= localISODate() && active.every((b) => ids.includes(b.id))) out.push({ day: d, slot })
    }
    return out.sort((a, b) => a.day.localeCompare(b.day) || a.slot.localeCompare(b.slot)).slice(0, 6)
  }, [byKey, active])

  return (
    <section className="glass-card min-w-0 rounded-3xl p-4 sm:p-6">
      <h2 className="text-lg font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>
        Disponibilités des apiculteurs
      </h2>
      <p className="mt-1 text-sm text-ink-900/60">
        Plus la pastille est foncée, plus il y a d'apiculteurs disponibles. {active.length} apiculteur{active.length > 1 ? 's ont' : ' a'} répondu.
      </p>

      {common.length > 0 && (
        <div className="mt-4 rounded-2xl border border-forest-100 bg-forest-100/40 p-4">
          <p className="text-sm font-semibold text-forest-800">Créneaux où tout le monde est dispo</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {common.map((c) => (
              <li key={c.day + c.slot}>
                <button onClick={() => setDay(c.day)} className="h-10 rounded-xl bg-white px-3 text-sm font-medium text-forest-800 shadow-sm hover:bg-forest-100">
                  {new Date(c.day).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} · {SLOTS.find((s) => s.id === c.slot).label.toLowerCase()}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        <AvailabilityCalendar
          selected={day}
          onSelect={setDay}
          maxCount={Math.max(1, active.length)}
          slotsOf={(d) => ({ matin: count(d, 'matin'), apres_midi: count(d, 'apres_midi') })}
        />
        {day && (
          <div className="mt-4 rounded-2xl border border-forest-100 bg-cream-50 p-4">
            <p className="text-sm font-semibold capitalize text-ink-900">
              {new Date(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {SLOTS.map((s) => {
                const ids = byKey.get(`${day}|${s.id}`) ?? []
                const missing = active.filter((b) => !ids.includes(b.id))
                return (
                  <div key={s.id} className="rounded-xl bg-white p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-900/45">{s.label}</p>
                    <p className="mt-1 text-sm text-ink-900">{ids.length ? ids.map(nameOf).join(', ') : 'Personne'}</p>
                    {ids.length > 0 && missing.length > 0 && <p className="mt-1 text-xs text-ink-900/45">Indisponible : {missing.map((b) => b.name).join(', ')}</p>}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
