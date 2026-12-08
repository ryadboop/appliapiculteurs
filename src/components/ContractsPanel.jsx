import { useEffect, useRef, useState } from 'react'
import { HexBadge } from './Hero'
import { PlusIcon, MoreIcon } from './icons'
import { AddContractDialog, ConfirmDialog, TerminateContractDialog } from './ContractDialogs'
import { engagementProgress, formatDate, formatEuro, formatRemaining, nextAnniversary } from '../lib/hives'
import { nextBilling } from '../lib/billing'

const long = { day: 'numeric', month: 'long', year: 'numeric' }

function statusChip(c) {
  if (c.status === 'ended') return { text: 'Terminé', cls: 'bg-[#EAF1EE] text-[#4F6A5F]' }
  if (c.terminating) return { text: `Arrêt le ${formatDate(c.serviceEndDate)}`, cls: 'bg-honey-100 text-honey-600' }
  if (c.status === 'pending') return { text: 'À démarrer', cls: 'bg-honey-100 text-honey-600' }
  if (c.status === 'renewal') return { text: 'Reconduction tacite', cls: 'bg-honey-100 text-honey-600' }
  return { text: 'Engagement en cours', cls: 'bg-forest-100 text-forest-800' }
}

function RowKV({ label, value }) {
  return (
    <div className="flex justify-between gap-3 py-1.5 text-sm">
      <span className="text-ink-900/60">{label}</span>
      <b className="text-right">{value}</b>
    </div>
  )
}

export function Menu({ items }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  if (!items.length) return null
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label="Actions sur le contrat" onClick={() => setOpen((o) => !o)} className="flex size-11 items-center justify-center rounded-xl text-ink-900/60 hover:bg-forest-100">
        <MoreIcon className="h-5 w-5" />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-20 w-60 rounded-2xl border border-[#dce8e2] bg-white p-1.5 shadow-xl">
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              onClick={() => {
                setOpen(false)
                it.onClick()
              }}
              className={`flex h-11 w-full items-center rounded-xl px-3 text-left text-sm font-semibold hover:bg-cream-50 ${it.danger ? 'text-red-700' : 'text-ink-900'}`}
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function ContractCard({ c, isAdmin, onAction }) {
  const chip = statusChip(c)
  const live = c.status !== 'ended'
  const next = nextBilling(c)
  const items = []
  if (isAdmin && live && !c.terminating) items.push({ label: 'Signaler l’arrêt', onClick: () => onAction('terminate', c) })
  if (isAdmin && live && c.terminating) items.push({ label: 'Annuler l’arrêt', onClick: () => onAction('cancel', c) })
  if (isAdmin && !c.isPrincipal) items.push({ label: 'Supprimer ce contrat', danger: true, onClick: () => onAction('remove', c) })

  const progress = engagementProgress(c.startDate)
  const remaining =
    c.status === 'ended'
      ? `Terminé le ${formatDate(c.serviceEndDate, long)}`
      : c.status === 'pending'
        ? `Démarre le ${formatDate(c.startDate, long)}`
        : c.status === 'renewal'
          ? 'Engagement de 3 ans terminé'
          : formatRemaining(c.startDate)
  const endOfEngagement = new Date(new Date(c.startDate).getFullYear() + 3, new Date(c.startDate).getMonth(), new Date(c.startDate).getDate())

  return (
    <div className={`rounded-2xl border border-[#dce8e2] p-4 ${live ? 'bg-white' : 'bg-[#F7FBF9]'}`}>
      <div className="flex items-center gap-3">
        <HexBadge size={48}>{c.hiveCount}</HexBadge>
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>{c.label}</p>
          <p className="text-[13px] text-ink-900/60">
            {c.hiveCount} ruche{c.hiveCount > 1 ? 's' : ''} · depuis le {formatDate(c.startDate, { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <Menu items={items} />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold ${chip.cls}`}>{chip.text}</span>
        <span className="text-[13px] font-bold">{remaining}</span>
      </div>
      {c.status !== 'pending' && (
        <>
          <div className="mt-2 h-2 rounded-full bg-forest-100" role="img" aria-label={`Engagement : ${Math.round(progress * 100)} %`}>
            <div className="h-2 rounded-full bg-brand-500" style={{ width: `${Math.max(2, Math.round(progress * 100))}%` }} />
          </div>
          <p className="mt-1.5 text-[12.5px] text-ink-900/60">
            {c.status === 'renewal'
              ? `Reconduction tacite annuelle · prochaine date anniversaire le ${formatDate(nextAnniversary(c.startDate), long)}`
              : `Engagement jusqu’au ${formatDate(endOfEngagement, long)}, puis reconduction tacite annuelle`}
          </p>
        </>
      )}
      {c.terminating && (
        <p className="mt-2 rounded-xl bg-honey-100 px-3 py-2 text-[13px] font-semibold text-honey-600">
          Arrêt demandé le {formatDate(c.terminationRequestedOn, long)} · fin de service le {formatDate(c.serviceEndDate, long)}
          {isAdmin && c.terminationBalance != null && ` · solde ${formatEuro(c.terminationBalance)}`}
        </p>
      )}

      {isAdmin && (
        <div className="mt-3 border-t border-[#dce8e2] pt-2">
          <RowKV label="Prix annuel" value={`${formatEuro(c.revenue)} HT`} />
          <RowKV label="Prochaine facturation" value={next ? formatDate(next, long) : '—'} />
        </div>
      )}
    </div>
  )
}

export default function ContractsPanel({ hive, isAdmin, actions }) {
  const [dialog, setDialog] = useState(null) // { type, contract }
  const contracts = hive.contracts
  const nextAll = contracts.map((c) => nextBilling(c)).filter(Boolean).sort()[0]

  const onAction = (type, contract) => setDialog({ type, contract })

  return (
    <section>
      {isAdmin && (
        <div className="mb-3 grid grid-cols-2 gap-3 rounded-2xl border border-[#dce8e2] bg-white p-4">
          <div>
            <p className="text-xs font-semibold text-ink-900/60">CA annuel HT</p>
            <p className="text-xl font-semibold" style={{ fontFamily: 'var(--font-display)' }}>{formatEuro(hive.revenue)}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-ink-900/60">Prochaine facturation</p>
            <p className="text-xl font-semibold" style={{ fontFamily: 'var(--font-display)' }}>{nextAll ? formatDate(nextAll, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</p>
          </div>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-xl font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>
          Contrats <span className="font-sans text-sm font-semibold text-ink-900/60">· {contracts.length}</span>
        </h3>
        {isAdmin && (
          <button type="button" onClick={() => setDialog({ type: 'add' })} className="flex h-11 items-center gap-2 rounded-xl bg-forest-800 px-4 text-sm font-bold text-white transition hover:bg-forest-700">
            <PlusIcon className="h-4 w-4" /> Ajouter un contrat
          </button>
        )}
      </div>

      <div className="space-y-3">
        {contracts.map((c) => (
          <ContractCard key={c.key} c={c} isAdmin={isAdmin} onAction={onAction} />
        ))}
      </div>

      {dialog?.type === 'add' && <AddContractDialog hive={hive} onClose={() => setDialog(null)} onAdd={(v) => actions.addContract(hive.id, v)} />}
      {dialog?.type === 'terminate' && (
        <TerminateContractDialog hive={hive} contract={dialog.contract} onClose={() => setDialog(null)} onTerminate={(v) => actions.terminateContract(dialog.contract, v)} />
      )}
      {dialog?.type === 'cancel' && (
        <ConfirmDialog title="Annuler l’arrêt du contrat ?" confirmLabel="Annuler l’arrêt" onClose={() => setDialog(null)} onConfirm={() => actions.cancelTermination(dialog.contract)}>
          Le contrat {dialog.contract.label} repartira normalement (engagement ou reconduction tacite), sans date de fin.
        </ConfirmDialog>
      )}
      {dialog?.type === 'remove' && (
        <ConfirmDialog title="Supprimer ce contrat ?" confirmLabel="Supprimer" danger onClose={() => setDialog(null)} onConfirm={() => actions.removeContract(dialog.contract)}>
          {dialog.contract.label} ({dialog.contract.hiveCount} ruche{dialog.contract.hiveCount > 1 ? 's' : ''}) sera retiré de la fiche. À utiliser pour corriger une erreur de saisie.
        </ConfirmDialog>
      )}
    </section>
  )
}
