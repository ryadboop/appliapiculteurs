import { Link } from 'react-router-dom'
import { useAgenda } from '../hooks/useAgenda'
import { VisitCard } from '../components/VisitCard'
import AgendaModals from '../components/AgendaModals'
import { useAuth } from '../hooks/useAuth'

function Stat({ value, label, tone }) {
  return (
    <div className="glass-card rounded-2xl px-3 py-3 text-center">
      <p className={`text-2xl font-semibold ${tone}`} style={{ fontFamily: 'var(--font-display)' }}>{value}</p>
      <p className="mt-0.5 text-[11px] text-ink-900/50">{label}</p>
    </div>
  )
}

export default function MesRuchesPage() {
  const { isBeekeeper, user } = useAuth()
  const agenda = useAgenda({ onlyMine: true })
  const { rows, counts, loading, setModal } = agenda
  const todo = counts.overdue + counts.soon

  if (!isBeekeeper) {
    return (
      <main className="mx-auto w-full max-w-3xl px-5 py-10">
        <div className="glass-card rounded-3xl p-8 text-center">
          <p className="font-medium text-ink-900">Ton compte n'est lié à aucun apiculteur.</p>
          <p className="mt-2 text-sm text-ink-900/50">Un administrateur doit le rattacher à ton nom (Admin → Comptes &amp; accès).</p>
        </div>
      </main>
    )
  }

  // Ruchers regroupés par client : on voit d'un coup d'œil chaque site
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 md:py-12">
      <p className="text-sm text-ink-900/45">{user?.email}</p>
      <h1 className="text-3xl font-semibold text-ink-900 md:text-4xl" style={{ fontFamily: 'var(--font-display)' }}>
        Mes ruches
      </h1>

      <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
        <Stat value={rows.length} label="Mes ruchers" tone="text-forest-800" />
        <Stat value={todo} label="À faire" tone={todo > 0 ? 'text-red-600' : 'text-forest-800'} />
        <Stat value={counts.planned} label="Planifiés" tone="text-forest-800" />
      </div>

      {todo > 0 && (
        <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {todo} passage{todo > 1 ? 's' : ''} à effectuer ou en retard. Les ruchers concernés sont en haut de la liste.
        </div>
      )}

      <div className="mt-5 space-y-3">
        {loading && <div className="glass-card rounded-3xl px-6 py-12 text-center text-sm text-ink-900/45">Chargement…</div>}
        {!loading && rows.length === 0 && (
          <div className="glass-card rounded-3xl px-6 py-12 text-center text-sm text-ink-900/45">Aucun rucher ne t'est encore assigné.</div>
        )}
        {rows.map(({ hive, lastVisit, state }) => (
          <div key={hive.id}>
            <VisitCard
              hive={hive}
              state={state}
              lastVisit={lastVisit}
              onLog={() => setModal({ type: 'log', hive })}
              onPlan={() => setModal({ type: 'plan', hive, currentDate: state.plannedDate })}
              onEditVisit={(v) => setModal({ type: 'edit', visit: v })}
            />
          </div>
        ))}
      </div>

      <p className="mt-6 text-center text-xs text-ink-900/40">
        Fiches client : <Link className="underline" to="/ruchers">onglet Ruchers</Link> · Les photos sont stockées durablement dans Supabase.
      </p>
      <AgendaModals agenda={agenda} />
    </main>
  )
}
