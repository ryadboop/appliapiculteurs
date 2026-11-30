import { useMemo, useState } from 'react'
import { useAgenda } from '../hooks/useAgenda'
import { VisitCard } from '../components/VisitCard'
import AgendaModals from '../components/AgendaModals'
import { SearchIcon, CameraIcon } from '../components/icons'
import { hiveMatchesSearch, formatDateTime } from '../lib/hives'

const FILTERS = [
  { id: 'todo', label: 'À faire', kinds: ['overdue', 'soon'] },
  { id: 'planned', label: 'Planifiés', kinds: ['planned'] },
  { id: 'ok', label: 'À jour', kinds: ['ok'] },
  { id: 'all', label: 'Tous', kinds: ['overdue', 'soon', 'planned', 'ok', 'pending'] },
  { id: 'history', label: 'Historique' },
]

export default function PassagesPage() {
  const agenda = useAgenda({ onlyMine: false })
  const { rows, counts, visits, hives, loading, setModal, isAdmin, myBeekeeperId } = agenda
  const [filter, setFilter] = useState('todo')
  const [search, setSearch] = useState('')

  const current = FILTERS.find((f) => f.id === filter)
  const countFor = (f) => (f.kinds ? f.kinds.reduce((n, k) => n + counts[k], 0) : null)

  const shownRows = useMemo(
    () => rows.filter((r) => current.kinds?.includes(r.state.kind) && hiveMatchesSearch(r.hive, search)),
    [rows, current, search]
  )

  const history = useMemo(() => {
    const byId = Object.fromEntries(hives.map((h) => [h.id, h]))
    return visits
      .filter((v) => byId[v.hiveId] && (isAdmin || byId[v.hiveId].beekeeperId === myBeekeeperId) && hiveMatchesSearch(byId[v.hiveId], search))
      .slice(0, 60)
      .map((v) => ({ visit: v, hive: byId[v.hiveId] }))
  }, [visits, hives, search, isAdmin, myBeekeeperId])

  if (!loading && !isAdmin && !myBeekeeperId) {
    return (
      <main className="mx-auto w-full max-w-3xl px-5 py-10">
        <div className="glass-card rounded-3xl p-8 text-center">
          <p className="font-medium text-ink-900">Ton compte n'est lié à aucun apiculteur.</p>
          <p className="mt-2 text-sm text-ink-900/50">Demande à un administrateur de le rattacher à ton nom (Admin → Comptes &amp; accès).</p>
        </div>
      </main>
    )
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 md:py-12">
      <h1 className="text-3xl font-semibold text-ink-900 md:text-4xl" style={{ fontFamily: 'var(--font-display)' }}>
        Passages
      </h1>
      <p className="mt-2 max-w-xl text-sm text-ink-900/50">
        {isAdmin ? 'Tous les ruchers.' : 'Tes ruchers.'} Un passage par mois : photo + commentaire pour valider, date et heure automatiques.
      </p>

      <div className="relative mt-5">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-900/30" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher un rucher ou un client…"
          className="h-12 w-full rounded-2xl border border-forest-100 bg-white/70 pl-10 pr-3.5 text-base sm:text-sm text-ink-900 outline-none focus:ring-2 focus:ring-honey-400"
        />
      </div>

      <div className="no-scrollbar mt-4 -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {FILTERS.map((f) => {
          const n = countFor(f)
          const on = filter === f.id
          const alert = f.id === 'todo' && n > 0
          return (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`shrink-0 rounded-full px-4 h-10 text-sm font-medium transition ${
                on ? 'bg-forest-800 text-white' : 'bg-white/70 text-ink-900/65 border border-forest-100 hover:bg-white'
              }`}
            >
              {f.label}
              {n !== null && (
                <span className={`ml-1.5 rounded-full px-1.5 text-xs ${on ? 'bg-white/20' : alert ? 'bg-red-100 text-red-600' : 'bg-forest-100 text-forest-800'}`}>{n}</span>
              )}
            </button>
          )
        })}
      </div>

      <div className="mt-5 space-y-3">
        {loading && <Empty>Chargement…</Empty>}
        {!loading && filter !== 'history' && shownRows.length === 0 && (
          <Empty>{filter === 'todo' ? 'Rien à faire pour le moment — tous les passages sont à jour 🐝' : 'Aucun rucher dans cette vue.'}</Empty>
        )}
        {filter !== 'history' &&
          shownRows.map(({ hive, lastVisit, state }) => (
            <VisitCard
              key={hive.id}
              hive={hive}
              state={state}
              lastVisit={lastVisit}
              showBeekeeper={isAdmin}
              onLog={() => setModal({ type: 'log', hive })}
              onPlan={() => setModal({ type: 'plan', hive, currentDate: state.plannedDate })}
              onEditVisit={(v) => setModal({ type: 'edit', visit: v })}
            />
          ))}

        {filter === 'history' && history.length === 0 && !loading && <Empty>Aucun passage enregistré.</Empty>}
        {filter === 'history' &&
          history.map(({ visit, hive }) => (
            <div key={visit.id} className="glass-card flex gap-3 rounded-2xl p-3 sm:p-4">
              {visit.photoUrl ? (
                <img src={visit.photoUrl} alt="" loading="lazy" className="size-16 shrink-0 rounded-xl object-cover" />
              ) : (
                <div className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-forest-100 text-forest-800"><CameraIcon className="w-5 h-5" /></div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink-900">{hive.name}</p>
                <p className="text-xs text-ink-900/50">{formatDateTime(visit.visitedAt)}</p>
                <p className="mt-1 text-xs text-ink-900/70 line-clamp-2">{visit.note}</p>
              </div>
              <button onClick={() => setModal({ type: 'edit', visit })} className="self-start rounded-lg px-2 py-1 text-xs text-forest-700 hover:bg-forest-100">
                Corriger
              </button>
            </div>
          ))}
      </div>

      <AgendaModals agenda={agenda} />
    </main>
  )
}

function Empty({ children }) {
  return <div className="glass-card rounded-3xl px-6 py-12 text-center text-sm text-ink-900/45">{children}</div>
}
