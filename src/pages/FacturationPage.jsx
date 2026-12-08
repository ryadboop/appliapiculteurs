import { useEffect, useMemo, useState } from 'react'
import Hero, { HeroStat } from '../components/Hero'
import Modal from '../components/Modal'
import { Menu } from '../components/ContractsPanel'
import { ConfirmDialog, TerminateContractDialog } from '../components/ContractDialogs'
import { AlertIcon, CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, DownloadIcon, UndoIcon } from '../components/icons'
import { useHives } from '../hooks/useHives'
import { useBilling } from '../hooks/useBilling'
import { downloadCsv } from '../lib/csv'
import { formatDate, formatEuro } from '../lib/hives'
import { addMonths, itemsForRange, lateItems, monthTitle, ordinalLabel, sameMonth, startOfMonth } from '../lib/billing'

const endOfMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0)
const ymKey = (d) => `${d.getFullYear()}-${d.getMonth()}`
const dateFull = { day: 'numeric', month: 'short', year: 'numeric' }

function StatusChip({ item }) {
  if (item.status === 'done') {
    return (
      <span className="inline-flex h-6 items-center gap-1 rounded-full bg-forest-100 px-2.5 text-xs font-bold text-forest-800">
        <CheckIcon className="h-3.5 w-3.5" /> Facturé le {formatDate(item.event.validatedAt, { day: 'numeric', month: 'short' })}
      </span>
    )
  }
  if (item.status === 'late') return <span className="inline-flex h-6 items-center rounded-full bg-red-50 px-2.5 text-xs font-bold text-red-700">En retard</span>
  return <span className="inline-flex h-6 items-center rounded-full bg-honey-100 px-2.5 text-xs font-bold text-honey-600">À facturer</span>
}

function ItemRow({ item, busy, onValidate, onAskCancel, onTerminate }) {
  const { hive, contract } = item
  const done = item.status === 'done'
  const termination = item.kind === 'termination'
  const canStop = contract.status !== 'ended' && !contract.terminating && !termination
  const menu = canStop ? [{ label: 'Signaler l’arrêt du contrat', onClick: () => onTerminate(item) }] : []
  const contractText = termination
    ? `Arrêt anticipé · fin de service ${formatDate(contract.serviceEndDate)}`
    : `${contract.label} · ${contract.hiveCount} ruche${contract.hiveCount > 1 ? 's' : ''}`
  const dueText = termination ? 'Solde de résiliation' : ordinalLabel(item.n)

  const action = done ? (
    <button type="button" onClick={() => onAskCancel(item)} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#dce8e2] bg-white px-4 text-sm font-bold text-forest-800 transition hover:bg-forest-100">
      <UndoIcon className="h-4 w-4" /> Annuler
    </button>
  ) : (
    <button type="button" disabled={busy} onClick={() => onValidate(item)} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-forest-800 px-4 text-sm font-bold text-white transition hover:bg-forest-700 disabled:opacity-60">
      <CheckIcon className="h-4 w-4" /> Marquer facturé
    </button>
  )

  return (
    <li className={done ? 'bg-[#F7FBF9]' : 'bg-white'}>
      {/* Ordinateur */}
      <div className="hidden items-center gap-3 px-5 py-3 md:grid md:grid-cols-[2.2fr_1.6fr_1.3fr_1fr_1.5fr_auto]">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-bold">
            {hive.name}
            {termination && <span className="ml-2 inline-flex h-6 items-center rounded-full bg-red-50 px-2.5 align-middle text-xs font-bold text-red-700">Solde de résiliation</span>}
          </p>
          <p className="truncate text-[13px] text-ink-900/60">{hive.client} · {hive.site}</p>
        </div>
        <p className="text-sm">{contractText}</p>
        <div className="text-sm">
          <b>{formatDate(item.dueDate, dateFull)}</b>
          <p className="text-xs text-ink-900/60">{dueText}</p>
        </div>
        <p className="text-right text-[17px] font-semibold" style={{ fontFamily: 'var(--font-display)' }}>{formatEuro(item.amount)}</p>
        <div className="pl-2">
          <StatusChip item={item} />
          {done && item.event.validatedBy && <p className="mt-0.5 text-xs text-ink-900/60">par {item.event.validatedBy}</p>}
        </div>
        <div className="flex items-center justify-end gap-1">
          {action}
          {menu.length > 0 ? <Menu items={menu} /> : <span className="w-11" />}
        </div>
      </div>

      {/* Mobile */}
      <div className="space-y-2.5 p-4 md:hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-bold">{hive.name}</p>
            <p className="text-[13px] text-ink-900/60">{hive.client} · {contractText}</p>
          </div>
          <p className="whitespace-nowrap text-xl font-semibold" style={{ fontFamily: 'var(--font-display)' }}>{formatEuro(item.amount)}</p>
        </div>
        <div className="flex items-center justify-between gap-2 text-[13px] text-ink-900/60">
          <span>Échéance du <b className="text-ink-900">{formatDate(item.dueDate, dateFull)}</b> · {dueText}</span>
          <StatusChip item={item} />
        </div>
        <div className="flex items-center gap-2 [&>button]:flex-1 [&>button]:min-h-12">
          {action}
          {menu.length > 0 && <Menu items={menu} />}
        </div>
      </div>
    </li>
  )
}

export default function FacturationPage() {
  const { hives, loading, terminateContract } = useHives()
  const { events, validate, cancel, error } = useBilling()
  const now = useMemo(() => new Date(), [])
  const currentMonth = startOfMonth(now)

  const [month, setMonth] = useState(currentMonth)
  const [tab, setTab] = useState('todo')
  const [view, setView] = useState('month')
  const [picker, setPicker] = useState(false)
  const [toast, setToast] = useState(null)
  const [askCancel, setAskCancel] = useState(null)
  const [terminate, setTerminate] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [busy, setBusy] = useState(false)

  const monthItems = useMemo(() => itemsForRange(hives, events, month, endOfMonth(month), now), [hives, events, month, now])
  const late = useMemo(() => lateItems(hives, events, now), [hives, events, now])

  const stats = useMemo(() => {
    const toDo = monthItems.filter((i) => i.status !== 'done')
    const done = monthItems.filter((i) => i.status === 'done')
    const sum = (a) => a.reduce((s, i) => s + i.amount, 0)
    return { toDoN: toDo.length, doneN: done.length, toDo: sum(toDo), done: sum(done), total: sum(monthItems) }
  }, [monthItems])

  const monthChoices = useMemo(() => {
    const first = addMonths(currentMonth, -6)
    const last = endOfMonth(addMonths(currentMonth, 12))
    const all = itemsForRange(hives, events, first, last, now)
    const by = new Map()
    for (const i of all) {
      const d = new Date(i.dueDate)
      const k = ymKey(d)
      const b = by.get(k) ?? { late: 0, todo: 0, done: 0 }
      b[i.status === 'late' ? 'late' : i.status === 'done' ? 'done' : 'todo'] += 1
      by.set(k, b)
    }
    return Array.from({ length: 19 }, (_, idx) => {
      const d = addMonths(currentMonth, idx - 6)
      const b = by.get(ymKey(d)) ?? { late: 0, todo: 0, done: 0 }
      const future = d > currentMonth
      let note = '—'
      let tone = 'muted'
      if (b.late) { note = `${b.late} en retard`; tone = 'late' }
      else if (b.todo) note = future ? `${b.todo} prévue${b.todo > 1 ? 's' : ''}` : `${b.todo} à facturer`
      else if (b.done) note = 'tout facturé'
      return { date: d, note, tone }
    })
  }, [hives, events, currentMonth, now])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(t)
  }, [toast])

  const run = async (fn) => {
    setBusy(true)
    setActionError(null)
    try {
      await fn()
    } catch (err) {
      setActionError(err?.message || 'Action impossible.')
    } finally {
      setBusy(false)
    }
  }

  const onValidate = (item) =>
    run(async () => {
      const id = await validate(item)
      setToast({ id, label: `${item.hive.name} · ${formatEuro(item.amount)}` })
    })

  const shown = useMemo(() => {
    const base = view === 'late' ? late : monthItems
    if (view === 'late') return base
    if (tab === 'todo') return base.filter((i) => i.status !== 'done')
    if (tab === 'done') return base.filter((i) => i.status === 'done')
    return base
  }, [view, late, monthItems, tab])

  const exportCsv = () =>
    downloadCsv(
      `facturation-${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}.csv`,
      ['Rucher', 'Client', 'Contrat', 'Échéance', 'Type', 'Montant (€ HT)', 'Statut', 'Validé par'],
      monthItems.map((i) => [i.hive.name, i.hive.client, i.contract.label, i.dueDate, i.kind === 'termination' ? 'Solde de résiliation' : ordinalLabel(i.n), i.amount, i.status === 'done' ? 'Facturé' : i.status === 'late' ? 'En retard' : 'À facturer', i.event?.validatedBy ?? ''])
    )

  const arrow = 'flex size-12 items-center justify-center rounded-2xl bg-white/16 transition hover:bg-white/25'
  const tabBtn = (id, label, n) => (
    <button key={id} type="button" onClick={() => setTab(id)} className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-bold transition ${tab === id ? 'bg-forest-800 text-white' : 'text-ink-900/60 hover:bg-forest-100'}`}>
      {label} <span className="text-xs opacity-90">{n}</span>
    </button>
  )

  return (
    <main className="mx-auto max-w-6xl px-4 pb-10 pt-4 sm:px-6 md:pt-7">
      <Hero
        title="Facturation"
        subtitle="Échéances annuelles des contrats, à valider une fois la facture émise."
        actions={
          <div className="flex w-full items-center gap-1.5 md:w-auto">
            <button type="button" aria-label="Mois précédent" onClick={() => { setView('month'); setMonth(addMonths(month, -1)) }} className={arrow}><ChevronLeftIcon className="h-5 w-5" /></button>
            <button type="button" onClick={() => setPicker(true)} className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-white/24 px-5 text-base font-bold md:min-w-[12.5rem] md:flex-none">
              {monthTitle(month)} <ChevronDownIcon className="h-[18px] w-[18px]" />
            </button>
            <button type="button" aria-label="Mois suivant" onClick={() => { setView('month'); setMonth(addMonths(month, 1)) }} className={arrow}><ChevronRightIcon className="h-5 w-5" /></button>
            {!sameMonth(month, currentMonth) && (
              <button type="button" onClick={() => { setView('month'); setMonth(currentMonth) }} className="hidden h-12 items-center rounded-2xl bg-white/16 px-4 text-sm font-bold transition hover:bg-white/25 md:flex">Aujourd’hui</button>
            )}
          </div>
        }
      >
        <div className="flex flex-wrap gap-x-10 gap-y-3">
          <HeroStat value={formatEuro(stats.toDo)} label={`à facturer · ${stats.toDoN} échéance${stats.toDoN > 1 ? 's' : ''}`} />
          <HeroStat value={formatEuro(stats.done)} label={`facturé · ${stats.doneN} échéance${stats.doneN > 1 ? 's' : ''}`} />
          <HeroStat value={formatEuro(stats.total)} label="total du mois" />
        </div>
      </Hero>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {view === 'month' ? (
          <div className="flex w-full gap-1 rounded-2xl border border-[#dce8e2] bg-white p-1 md:w-[26rem]">
            {tabBtn('todo', 'À facturer', stats.toDoN)}
            {tabBtn('done', 'Facturé', stats.doneN)}
            {tabBtn('all', 'Tous', monthItems.length)}
          </div>
        ) : (
          <button type="button" onClick={() => setView('month')} className="flex h-11 items-center gap-2 rounded-xl border border-[#dce8e2] bg-white px-4 text-sm font-bold text-forest-800">
            <ChevronLeftIcon className="h-4 w-4" /> Retour à {monthTitle(month)}
          </button>
        )}
        <button type="button" onClick={exportCsv} className="hidden h-11 items-center gap-2 rounded-xl border border-[#dce8e2] bg-white px-4 text-sm font-bold text-forest-800 transition hover:bg-forest-100 md:flex">
          <DownloadIcon className="h-[18px] w-[18px]" /> Exporter en CSV
        </button>
      </div>

      {view === 'month' && late.length > 0 && (
        <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700">
          <AlertIcon className="h-5 w-5 shrink-0" />
          <span className="flex-1">{late.length} facturation{late.length > 1 ? 's' : ''} des mois passés non validée{late.length > 1 ? 's' : ''}</span>
          <button type="button" onClick={() => setView('late')} className="h-10 rounded-xl border border-red-200 bg-white px-3.5">Les voir</button>
        </div>
      )}
      {(actionError || error) && <p className="mt-3 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{actionError || `Lecture de la facturation impossible : ${error}. As-tu lancé la migration 009 ?`}</p>}

      <section className="mt-3 overflow-hidden rounded-3xl border border-[#dce8e2] bg-white">
        <div className="hidden grid-cols-[2.2fr_1.6fr_1.3fr_1fr_1.5fr_auto] gap-3 px-5 py-3 text-[12.5px] font-bold text-ink-900/60 md:grid">
          <span>Rucher</span><span>Contrat</span><span>Échéance</span><span className="text-right">Montant HT</span><span className="pl-2">Statut</span><span className="w-[10.5rem]" />
        </div>
        {loading ? (
          <p className="px-5 py-12 text-center text-sm text-ink-900/60">Chargement…</p>
        ) : shown.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-ink-900/60">
            {view === 'late' ? 'Aucune facturation en retard.' : tab === 'done' ? `Rien n’est encore facturé en ${monthTitle(month)}.` : `Aucune échéance à facturer en ${monthTitle(month)}.`}
          </p>
        ) : (
          <ul className="divide-y divide-[#dce8e2] border-t border-[#dce8e2] md:border-t">
            {shown.map((item) => (
              <ItemRow key={item.key} item={item} busy={busy} onValidate={onValidate} onAskCancel={setAskCancel} onTerminate={setTerminate} />
            ))}
          </ul>
        )}
        {view === 'month' && shown.length > 0 && (
          <div className="flex items-center justify-between border-t-2 border-[#dce8e2] px-5 py-3.5 text-sm">
            <span className="text-ink-900/60">{shown.length} échéance{shown.length > 1 ? 's' : ''}</span>
            <span className="text-lg font-semibold" style={{ fontFamily: 'var(--font-display)' }}>Total {formatEuro(shown.reduce((s, i) => s + i.amount, 0))} HT</span>
          </div>
        )}
      </section>

      <button type="button" onClick={exportCsv} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#dce8e2] bg-white text-sm font-bold text-forest-800 md:hidden">
        <DownloadIcon className="h-[18px] w-[18px]" /> Exporter en CSV
      </button>

      <Modal open={picker} onClose={() => setPicker(false)} maxWidth="max-w-sm">
        <div className="p-3">
          <p className="px-3 pb-2 pt-2 text-lg font-semibold" style={{ fontFamily: 'var(--font-display)' }}>Choisir un mois</p>
          <div className="max-h-[60vh] space-y-0.5 overflow-y-auto">
            {monthChoices.map(({ date, note, tone }) => {
              const on = sameMonth(date, month)
              return (
                <button key={ymKey(date)} type="button" onClick={() => { setMonth(date); setView('month'); setPicker(false) }} className={`flex h-12 w-full items-center justify-between rounded-xl px-3.5 text-left text-[15px] ${on ? 'bg-forest-100 font-bold text-forest-800' : 'font-semibold hover:bg-cream-50'}`}>
                  <span>{monthTitle(date)}</span>
                  <span className={`text-xs ${tone === 'late' ? 'font-bold text-red-700' : 'text-ink-900/60'}`}>{note}</span>
                </button>
              )
            })}
          </div>
          <p className="px-3 pb-2 pt-3 text-xs leading-snug text-ink-900/60">Mois passés : voir ce qui a été facturé. Mois à venir : prévoir.</p>
        </div>
      </Modal>

      {askCancel && (
        <ConfirmDialog title="Annuler la facturation ?" confirmLabel="Annuler la facturation" danger onClose={() => setAskCancel(null)} onConfirm={() => cancel(askCancel.event.id)}>
          {askCancel.hive.name} · {formatEuro(askCancel.amount)} (échéance du {formatDate(askCancel.dueDate, dateFull)}) repassera « à facturer ». L’annulation est enregistrée dans l’historique.
        </ConfirmDialog>
      )}
      {terminate && (
        <TerminateContractDialog hive={terminate.hive} contract={terminate.contract} onClose={() => setTerminate(null)} onTerminate={(v) => terminateContract(terminate.contract, v)} />
      )}

      {toast && (
        <div role="status" className="fixed bottom-24 left-1/2 z-50 flex h-[52px] -translate-x-1/2 items-center gap-4 whitespace-nowrap rounded-2xl bg-forest-950 py-0 pl-4 pr-2 text-sm font-semibold text-white shadow-2xl md:bottom-6">
          <CheckIcon className="h-[18px] w-[18px] text-[#6FE3B8]" /> Facturé · {toast.label}
          <button type="button" onClick={() => run(async () => { await cancel(toast.id); setToast(null) })} className="h-9 rounded-xl bg-white/15 px-3.5 font-bold">Annuler</button>
        </div>
      )}
    </main>
  )
}
