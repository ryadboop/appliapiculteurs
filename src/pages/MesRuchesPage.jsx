import { Link } from 'react-router-dom'
import { useAgenda } from '../hooks/useAgenda'
import { VisitCard } from '../components/VisitCard'
import AgendaModals from '../components/AgendaModals'
import { useAuth } from '../hooks/useAuth'
import Hero, { HeroStat } from '../components/Hero'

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
      <Hero
        title={`Bonjour${user?.email ? ' ' + user.email.split('@')[0].split('.')[0].replace(/^./, (c) => c.toUpperCase()) : ''}`}
        subtitle={todo > 0 ? `${todo} passage${todo > 1 ? 's' : ''} à faire ou en retard` : 'Aucun passage en retard, bravo.'}
      >
        <div className="flex gap-8">
          <HeroStat value={rows.length} label="mes ruchers" />
          <HeroStat value={todo} label="à faire" />
          <HeroStat value={counts.planned} label="planifiés" />
        </div>
      </Hero>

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
