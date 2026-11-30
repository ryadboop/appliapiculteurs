import { useMemo, useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon, CheckIcon } from './icons'
import { SLOTS } from '../hooks/useAvailabilities'
import { localISODate } from '../lib/hives'

const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
const DOW = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

function monthGrid(year, month) {
  const first = new Date(year, month, 1)
  const lead = (first.getDay() + 6) % 7
  const days = new Date(year, month + 1, 0).getDate()
  const cells = []
  for (let i = 0; i < lead; i++) cells.push(null)
  for (let d = 1; d <= days; d++) cells.push(localISODate(new Date(year, month, d)))
  return cells
}

/**
 * Calendrier mensuel. Chaque jour affiche deux demi-pastilles (matin à gauche,
 * après-midi à droite). `slotsOf(day)` renvoie { matin: n, apres_midi: n } où n est
 * un compteur (1/0 pour un apiculteur, nombre de personnes pour l'admin).
 */
export default function AvailabilityCalendar({ selected, onSelect, slotsOf, maxCount = 1, allowPast = false }) {
  const now = new Date()
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const cells = useMemo(() => monthGrid(ym.y, ym.m), [ym])
  const today = localISODate()
  const shift = (n) => setYm(({ y, m }) => {
    const d = new Date(y, m + n, 1)
    return { y: d.getFullYear(), m: d.getMonth() }
  })

  const shade = (n) => {
    if (!n) return 'bg-forest-100/60'
    const ratio = Math.min(1, n / Math.max(1, maxCount))
    return ratio >= 1 ? 'bg-forest-700' : ratio >= 0.5 ? 'bg-forest-600/80' : 'bg-forest-600/45'
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button onClick={() => shift(-1)} className="flex size-11 items-center justify-center rounded-xl text-ink-900/60 hover:bg-forest-100" aria-label="Mois précédent">
          <ChevronLeftIcon className="h-5 w-5" />
        </button>
        <p className="text-base font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>
          {MONTHS[ym.m]} {ym.y}
        </p>
        <button onClick={() => shift(1)} className="flex size-11 items-center justify-center rounded-xl text-ink-900/60 hover:bg-forest-100" aria-label="Mois suivant">
          <ChevronRightIcon className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-ink-900/40">
        {DOW.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((day, i) => {
          if (!day) return <span key={`e${i}`} />
          const past = !allowPast && day < today
          const s = slotsOf(day)
          const isSel = selected === day
          return (
            <button
              key={day}
              disabled={past}
              onClick={() => onSelect(day)}
              aria-pressed={isSel}
              aria-label={`${Number(day.slice(8))} ${MONTHS[ym.m]} : matin ${s.matin ? 'oui' : 'non'}, après-midi ${s.apres_midi ? 'oui' : 'non'}`}
              className={`flex h-14 flex-col items-center justify-between rounded-xl border py-1.5 text-sm transition disabled:opacity-30 sm:h-16 ${
                isSel ? 'border-forest-800 ring-2 ring-forest-800' : 'border-forest-100 hover:border-forest-700/40'
              } ${day === today ? 'bg-honey-100/60' : 'bg-white'}`}
            >
              <span className={`font-medium ${day === today ? 'text-honey-600' : 'text-ink-900'}`}>{Number(day.slice(8))}</span>
              <span className="flex w-8 gap-0.5 sm:w-10">
                <span className={`h-2 flex-1 rounded-l-full ${shade(s.matin)}`} />
                <span className={`h-2 flex-1 rounded-r-full ${shade(s.apres_midi)}`} />
              </span>
            </button>
          )
        })}
      </div>

      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-900/50">
        <span className="flex items-center gap-1.5">
          <span className="flex w-6 gap-0.5">
            <span className="h-2 flex-1 rounded-l-full bg-forest-700" />
            <span className="h-2 flex-1 rounded-r-full bg-forest-100" />
          </span>
          gauche = matin · droite = après-midi
        </span>
      </p>
    </div>
  )
}

export function SlotToggles({ day, isOn, onToggle, labelFor }) {
  const dayLabel = new Date(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const both = SLOTS.every((s) => isOn(s.id))
  return (
    <div className="mt-4 rounded-2xl border border-forest-100 bg-cream-50 p-4">
      <p className="text-sm font-semibold capitalize text-ink-900">{dayLabel}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {SLOTS.map((s) => {
          const on = isOn(s.id)
          return (
            <button
              key={s.id}
              onClick={() => onToggle([s.id], !on)}
              aria-pressed={on}
              className={`flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-medium transition ${
                on ? 'bg-forest-800 text-white' : 'border border-forest-100 bg-white text-ink-900/70 hover:bg-white'
              }`}
            >
              {on && <CheckIcon className="h-4 w-4" />}
              {labelFor ? labelFor(s) : s.label}
            </button>
          )
        })}
      </div>
      <button onClick={() => onToggle(SLOTS.map((s) => s.id), !both)} className="mt-2 h-11 w-full rounded-xl text-sm font-medium text-forest-700 hover:bg-forest-100">
        {both ? 'Retirer la journée entière' : 'Dispo toute la journée'}
      </button>
    </div>
  )
}
