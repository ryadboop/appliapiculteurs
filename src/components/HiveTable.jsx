import { AnimatePresence, motion } from 'framer-motion'
import DeleteHiveDialog from './DeleteHiveDialog'
import { HexBadge } from './Hero'
import EngagementRing from './EngagementRing'
import { engagementProgress, formatEuro, engagementLabel, placementLabel, statusLabel } from '../lib/hives'

const statusStyles = {
  active: 'bg-forest-100 text-forest-800',
  pending: 'bg-honey-100 text-honey-600',
  renewal: 'bg-honey-100 text-honey-600',
  ended: 'bg-[#EAF1EE] text-ink-900/70',
}

const stateChip = { overdue: 'bg-red-50 text-red-700', soon: 'bg-honey-100 text-honey-600' }
const stateTone = { overdue: 'late', soon: 'warn' }

export default function HiveTable({ hives, isAdmin, myBeekeeperId, stateByHive = {}, onDelete, onSelect, emptyMessage }) {
  const cols = isAdmin ? '1.6fr 1.2fr 1fr 1.4fr 0.9fr' : '1.6fr 1.2fr 1.4fr 0.9fr'

  return (
    <div className="glass-card overflow-hidden rounded-3xl">
      <div
        className="hidden md:grid gap-4 border-b border-forest-800/10 px-6 py-3 text-xs font-semibold text-ink-900/60"
        style={{ gridTemplateColumns: cols }}
      >
        <span>Rucher</span>
        <span>Client</span>
        {isAdmin && <span>CA annuel</span>}
        <span>Engagement 3 ans</span>
        <span className="text-right">Statut</span>
      </div>

      <div className="divide-y divide-forest-800/8">
        <AnimatePresence initial={false} mode="popLayout">
          {hives.map((hive, i) => {
            const ec = hive.engagementContract ?? hive
            const progress = engagementProgress(ec.startDate)
            return (
              <motion.div
                key={hive.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.3, delay: Math.min(i * 0.03, 0.2) }}
                onClick={() => onSelect?.(hive)}
                role="button"
                tabIndex={0}
                className="group cursor-pointer px-6 py-4 transition-colors hover:bg-mist-100/50"
              >
                {/* Version mobile */}
                <div className="md:hidden">
                  <RowMobile hive={hive} progress={progress} isAdmin={isAdmin} state={stateByHive[hive.id]} onDelete={onDelete} />
                </div>

                {/* Version bureau */}
                <div className="hidden md:grid gap-4 items-center" style={{ gridTemplateColumns: cols }}>
                  <div className="flex items-center gap-3">
                    <HexBadge size={48} tone={stateTone[stateByHive[hive.id]?.kind]}>{hive.hiveCount}</HexBadge>
                    <div className="leading-tight">
                      <p className="font-semibold text-ink-900 flex items-center gap-1.5">
                        {hive.name}
                        {myBeekeeperId && hive.beekeeperId === myBeekeeperId && (
                          <span className="text-[11px] font-semibold bg-honey-100 text-honey-600 px-1.5 py-0.5 rounded-full">
                            Vous
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-ink-900/50">
                        {hive.site} · {hive.hiveCount} ruche{hive.hiveCount > 1 ? 's' : ''} · {placementLabel[hive.placement]}
                      </p>
                    </div>
                  </div>

                  <div className="text-sm">
                    <p className="text-ink-900">{hive.client}</p>
                    <p className="text-xs text-ink-900/50">{hive.beekeeperName ? `Apiculteur · ${hive.beekeeperName}` : hive.region}</p>
                  </div>

                  {isAdmin && (
                    <p className="text-lg font-semibold text-ink-900" style={{ fontFamily: 'var(--font-mono)' }}>
                      {formatEuro(hive.revenue)}
                    </p>
                  )}

                  <EngagementRing
                    progress={progress}
                    size={44}
                    label={engagementLabel(ec)}
                    sublabel={`${hive.contracts?.length > 1 ? `${hive.contracts.length} contrats · ` : ''}Depuis le ${new Date(ec.startDate).toLocaleDateString('fr-FR')}`}
                  />

                  <div className="flex items-center gap-1 justify-end" onClick={(e) => e.stopPropagation()}>
                    <div className="flex flex-col items-end gap-1">
                      <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusStyles[hive.status]}`}>
                        {statusLabel[hive.status]}
                      </span>
                      {stateChip[stateByHive[hive.id]?.kind] && (
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${stateChip[stateByHive[hive.id].kind]}`}>{stateByHive[hive.id].label}</span>
                      )}
                    </div>
                    {isAdmin && <DeleteHiveDialog hive={hive} onDelete={() => onDelete(hive.id)} />}
                  </div>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>

        {hives.length === 0 && (
          <p className="px-6 py-14 text-center text-sm text-ink-900/50">
            {emptyMessage || 'Aucune ruche pour le moment · ajoutez votre première ruche pour démarrer.'}
          </p>
        )}
      </div>
    </div>
  )
}

function RowMobile({ hive, progress, isAdmin, state, onDelete }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <HexBadge size={48} tone={stateTone[state?.kind]}>{hive.hiveCount}</HexBadge>
          <div className="leading-tight">
            <p className="font-semibold text-ink-900">{hive.name}</p>
            <p className="text-xs text-ink-900/50">{hive.site}</p>
          </div>
        </div>
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[hive.status]}`}>
          {statusLabel[hive.status]}
        </span>
      </div>
      {stateChip[state?.kind] && <p className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${stateChip[state.kind]}`}>{state.label}</p>}
      <div className="flex items-center justify-between">
        <EngagementRing progress={progress} size={36} />
        <div className="text-right">
          {isAdmin && (
            <p className="font-semibold text-ink-900" style={{ fontFamily: 'var(--font-mono)' }}>
              {formatEuro(hive.revenue)}
            </p>
          )}
          <p className="text-xs text-ink-900/50">{hive.client}</p>
        </div>
      </div>
      {isAdmin && (
        <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
          <DeleteHiveDialog hive={hive} onDelete={() => onDelete(hive.id)} />
        </div>
      )}
    </div>
  )
}
