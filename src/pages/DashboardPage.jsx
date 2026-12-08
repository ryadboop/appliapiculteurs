import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { useHives } from '../hooks/useHives'
import { useAgenda } from '../hooks/useAgenda'
import { celebrate } from '../lib/celebrate'
import { formatEuro, hiveMatchesSearch, statusLabel } from '../lib/hives'
import Hero, { HeroStat } from '../components/Hero'
import AnimatedNumber from '../components/AnimatedNumber'
import AddHiveDialog from '../components/AddHiveDialog'
import HiveTable from '../components/HiveTable'
import HiveDetailDialog from '../components/HiveDetailDialog'

const FILTERS = [
  { id: 'all', label: 'Toutes' },
  { id: 'late', label: 'En retard' },
  { id: 'active', label: statusLabel.active },
  { id: 'pending', label: statusLabel.pending },
  { id: 'renewal', label: statusLabel.renewal },
  { id: 'ended', label: 'Terminés' },
]

export default function DashboardPage() {
  const { isAdmin, myBeekeeperId } = useAuth()
  const { hives: hivesRaw, loading, error, addHive, updateHive, updateHiveInfo, removeHive, addContract, terminateContract, cancelTermination, removeContract } = useHives()
  const agenda = useAgenda({ onlyMine: false })
  const stateByHive = useMemo(() => Object.fromEntries(agenda.rows.map((r) => [r.hive.id, r.state])), [agenda.rows])
  const lateCount = agenda.counts.overdue
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const year = new Date().getFullYear()

  // Si le compte connecté est lié à un profil apiculteur, ses propres
  // ruchers remontent en premier (tri stable, il voit aussi le reste).
  const hives = useMemo(() => {
    if (!myBeekeeperId) return hivesRaw
    const miens = hivesRaw.filter((h) => h.beekeeperId === myBeekeeperId)
    const autres = hivesRaw.filter((h) => h.beekeeperId !== myBeekeeperId)
    return [...miens, ...autres]
  }, [hivesRaw, myBeekeeperId])

  const visible = useMemo(() => {
    const parStatut = filter === 'all' ? hives : filter === 'late' ? hives.filter((h) => stateByHive[h.id]?.kind === 'overdue') : hives.filter((h) => h.status === filter)
    return parStatut.filter((h) => hiveMatchesSearch(h, search))
  }, [hives, filter, search, stateByHive])

  // KPIs cumulatifs sur l'ensemble du portefeuille actif (pas juste les
  // nouvelles installations de l'année) — cohérent avec la logique réelle du
  // projet d'origine : "Saison {year}" est l'étiquette de la période en
  // cours, la valeur reflète l'état actuel du parc de ruchers.
  const revenue = isAdmin ? hives.reduce((s, h) => s + (h.revenue ?? 0), 0) : 0
  const hiveCount = hives.reduce((s, h) => s + h.hiveCount, 0)
  const clientCount = new Set(hives.map((h) => h.client.trim().toLowerCase()).filter(Boolean)).size

  const create = async (hive) => {
    await addHive(hive)
    celebrate()
  }

  const handleDelete = async (id) => {
    await removeHive(id)
  }

  const selected = hives.find((h) => h.id === selectedId) ?? null

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-12">
      <Hero
        title="Ruchers"
        subtitle={`Saison ${year} · clôture et archivage automatiques chaque 1er janvier.`}
        actions={
          <>
            <Link
              to="/historique"
              aria-label="Historique"
              className="flex h-12 items-center gap-2 rounded-2xl bg-white/16 px-3.5 text-sm font-semibold text-white transition hover:bg-white/25 sm:px-4"
            >
              <ArchiveIcon className="w-5 h-5 sm:w-4 sm:h-4" /> <span className="hidden sm:inline">Historique</span>
            </Link>
            {isAdmin && <AddHiveDialog onCreate={create} hives={hives} />}
          </>
        }
      >
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <HeroStat value={<AnimatedNumber value={hiveCount} />} label={`ruches · ${hives.length} rucher${hives.length > 1 ? 's' : ''}`} />
          <HeroStat value={<AnimatedNumber value={clientCount} />} label="clients" />
          {isAdmin && <HeroStat value={<AnimatedNumber value={revenue} formatter={formatEuro} />} label="CA annuel HT" />}
        </div>
      </Hero>

      <section className="mt-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="relative"
        >
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-900/50" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un rucher ou un client…"
            className="h-11 w-full rounded-2xl border border-[#dce8e2] bg-white pl-10 pr-3.5 text-sm text-ink-900 outline-none transition focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
          />
        </motion.div>
      </section>

      <section className="mt-3">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="glass-card no-scrollbar flex items-center gap-2 overflow-x-auto rounded-3xl p-3"
        >
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`relative shrink-0 whitespace-nowrap rounded-2xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                filter === f.id ? 'text-white' : 'text-ink-900/60 hover:text-ink-900'
              }`}
            >
              {filter === f.id && (
                <motion.span layoutId="filter-pill" className="gradient-forest absolute inset-0 rounded-2xl" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
              )}
              <span className="relative z-10">{f.label}{f.id === 'late' && lateCount > 0 && <span className={`ml-1.5 rounded-full px-1.5 text-xs font-bold ${filter === f.id ? 'bg-white/25 text-white' : 'bg-red-50 text-red-700'}`}>{lateCount}</span>}</span>
            </button>
          ))}
          <span className="ml-auto hidden shrink-0 pr-2 text-xs text-ink-900/60 sm:block">
            {visible.length} rucher{visible.length > 1 ? 's' : ''}
          </span>
        </motion.div>
      </section>

      <section className="mt-4">
        {loading ? (
          <div className="glass-card rounded-3xl px-6 py-14 text-center text-sm text-ink-900/40">Chargement…</div>
        ) : error ? (
          <div className="glass-card rounded-3xl px-6 py-14 text-center text-sm text-red-600">{error}</div>
        ) : (
          <HiveTable
            hives={visible}
            isAdmin={isAdmin}
            myBeekeeperId={myBeekeeperId}
            stateByHive={stateByHive}
            onDelete={handleDelete}
            onSelect={(h) => setSelectedId(h.id)}
            emptyMessage={search.trim() ? `Aucun rucher ne correspond à « ${search} ».` : undefined}
          />
        )}
      </section>

      {selected && (
        <HiveDetailDialog
          hive={selected}
          contractActions={{ addContract, terminateContract, cancelTermination, removeContract }}
          hives={hives}
          isAdmin={isAdmin}
          canEditInfo={Boolean(myBeekeeperId) && selected.beekeeperId === myBeekeeperId}
          onClose={() => setSelectedId(null)}
          onSave={updateHive}
          onSaveInfo={updateHiveInfo}
        />
      )}
    </main>
  )
}function TrendIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
      <polyline points="17 6 23 6 23 12" />
    </svg>
  )
}
function ArchiveIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="2" y="4" width="20" height="5" rx="1" />
      <path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9M10 13h4" />
    </svg>
  )
}
function SearchIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  )
}