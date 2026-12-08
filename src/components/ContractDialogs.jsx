import { useMemo, useState } from 'react'
import Modal from './Modal'
import { AlertIcon, CheckIcon } from './icons'
import { PRICE_PER_HIVE, engagementCompleted, formatDate, formatEuro, localISODate, nextAnniversary } from '../lib/hives'
import { earlyBalance, lastDayOfMonth, monthTitle } from '../lib/billing'

const field =
  'h-12 w-full rounded-xl border border-[#dce8e2] bg-cream-50 px-3.5 text-[15px] text-ink-900 outline-none transition focus:ring-2 focus:ring-brand-500 focus:border-brand-500'
const lab = 'mb-1.5 block text-sm font-bold text-ink-900'

function Footer({ onCancel, children, disabled }) {
  return (
    <div className="mt-6 flex gap-2.5">
      <button type="button" onClick={onCancel} className="h-12 flex-1 rounded-xl border border-[#dce8e2] bg-white text-sm font-bold text-forest-800 transition hover:bg-forest-100">
        Annuler
      </button>
      <div className={`flex-[1.4] ${disabled ? 'pointer-events-none opacity-60' : ''}`}>{children}</div>
    </div>
  )
}

/** Ajout d'un contrat (ruches en plus) sur une fiche existante. */
export function AddContractDialog({ hive, onClose, onAdd }) {
  const [count, setCount] = useState(1)
  const [startDate, setStartDate] = useState(localISODate())
  const [price, setPrice] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const n = Number(count)
  const valid = Number.isInteger(n) && n > 0 && Boolean(startDate)

  const submit = async (e) => {
    e.preventDefault()
    if (!valid) return
    setSaving(true)
    setError(null)
    try {
      await onAdd({ hiveCount: n, startDate, price: price === '' ? null : Number(price) })
      onClose()
    } catch (err) {
      setError(err?.message || 'Ajout impossible.')
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={submit} className="p-6">
        <h3 className="text-xl font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>Ajouter un contrat</h3>
        <p className="mt-1 text-sm text-ink-900/70">
          {hive.name} · nouvelles ruches sur le même site, avec leur propre engagement de 3 ans.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className={lab}>Nombre de ruches</label>
            <input type="number" min="1" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} className={field} />
          </div>
          <div>
            <label className={lab}>Date de début</label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={field} />
          </div>
          <div className="sm:col-span-2">
            <label className={lab}>Prix annuel HT (facultatif)</label>
            <input type="number" min="0" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={valid ? `Tarif de base : ${formatEuro(n * PRICE_PER_HIVE)}` : ''} className={field} />
          </div>
        </div>
        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
        <Footer onCancel={onClose} disabled={!valid || saving}>
          <button type="submit" className="h-12 w-full rounded-xl bg-forest-800 text-sm font-bold text-white transition hover:bg-forest-700">
            {saving ? 'Ajout…' : 'Ajouter le contrat'}
          </button>
        </Footer>
      </form>
    </Modal>
  )
}

/** Arrêt d'un contrat : sans solde après les 3 ans, avec solde de résiliation pendant l'engagement. */
export function TerminateContractDialog({ hive, contract, onClose, onTerminate }) {
  const now = new Date()
  const today = localISODate(now)
  const early = !engagementCompleted(contract.startDate)
  const suggestion = useMemo(() => earlyBalance(contract, now), [contract]) // eslint-disable-line react-hooks/exhaustive-deps
  const [requestedOn, setRequestedOn] = useState(today)
  const [serviceEnd, setServiceEnd] = useState(localISODate(lastDayOfMonth(now)))
  const [balance, setBalance] = useState(String(suggestion.total))
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const tacitEnd = localISODate(nextAnniversary(contract.startDate))
  const balanceNum = Number(balance)
  const valid = Boolean(requestedOn) && (!early || (Boolean(serviceEnd) && Number.isFinite(balanceNum) && balanceNum >= 0))

  const submit = async (e) => {
    e.preventDefault()
    if (!valid) return
    setSaving(true)
    setError(null)
    try {
      await onTerminate({
        requestedOn,
        serviceEndDate: early ? serviceEnd : tacitEnd,
        balance: early ? balanceNum : null,
        reason: reason.trim(),
      })
      onClose()
    } catch (err) {
      setError(err?.message || "Impossible d'enregistrer l'arrêt.")
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={submit} className="p-6">
        <h3 className="text-xl font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>Signaler l’arrêt du contrat</h3>
        <p className="mt-1 text-sm text-ink-900/70">
          {hive.name} · {contract.label} · {contract.hiveCount} ruche{contract.hiveCount > 1 ? 's' : ''}
        </p>

        {early ? (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-honey-100 p-3.5 text-honey-600">
            <AlertIcon className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="text-sm leading-snug">
              <b>Résiliation anticipée.</b> Ce contrat est engagé jusqu’au {formatDate(new Date(new Date(contract.startDate).getFullYear() + 3, new Date(contract.startDate).getMonth(), new Date(contract.startDate).getDate()), { day: 'numeric', month: 'short', year: 'numeric' })} : le solde des échéances restantes reste dû.
            </p>
          </div>
        ) : (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-forest-100 p-3.5 text-forest-800">
            <CheckIcon className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="text-sm leading-snug">
              <b>Reconduction tacite.</b> Le contrat prendra fin à sa prochaine date anniversaire, le <b>{formatDate(tacitEnd, { day: 'numeric', month: 'long', year: 'numeric' })}</b>. Aucune facturation après cette date.
            </p>
          </div>
        )}

        <div className="mt-4 space-y-4">
          {early && (
            <>
              <div className="flex justify-between text-sm">
                <span className="text-ink-900/70">Échéances restantes</span>
                <b>{suggestion.remaining} × {formatEuro(suggestion.annual)}</b>
              </div>
              <div>
                <label className={lab}>Solde à facturer (HT)</label>
                <div className="relative">
                  <input type="number" min="0" inputMode="numeric" value={balance} onChange={(e) => setBalance(e.target.value)} className={`${field} border-2 border-brand-500 bg-white pr-24 text-lg font-semibold`} />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-900/60">modifiable</span>
                </div>
              </div>
            </>
          )}
          <div className={early ? 'grid gap-4 sm:grid-cols-2' : ''}>
            <div>
              <label className={lab}>Date de la demande</label>
              <input type="date" value={requestedOn} onChange={(e) => setRequestedOn(e.target.value)} className={field} />
            </div>
            {early && (
              <div>
                <label className={lab}>Fin de service</label>
                <input type="date" value={serviceEnd} onChange={(e) => setServiceEnd(e.target.value)} className={field} />
              </div>
            )}
          </div>
          <div>
            <label className={lab}>Motif (facultatif)</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex. fermeture du site" className={field} />
          </div>
        </div>

        {early && balanceNum > 0 && (
          <p className="mt-3 text-[13px] leading-snug text-ink-900/70">
            Une ligne « Solde de résiliation » sera ajoutée à la facturation de {monthTitle(new Date(requestedOn))}.
          </p>
        )}
        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

        <Footer onCancel={onClose} disabled={!valid || saving}>
          <button type="submit" className="h-12 w-full rounded-xl bg-red-700 text-sm font-bold text-white transition hover:bg-red-800">
            {saving ? 'Enregistrement…' : 'Valider l’arrêt'}
          </button>
        </Footer>
      </form>
    </Modal>
  )
}

/** Confirmation simple (annuler un arrêt, supprimer un contrat). */
export function ConfirmDialog({ title, children, confirmLabel, danger = false, onClose, onConfirm }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const run = async () => {
    setSaving(true)
    setError(null)
    try {
      await onConfirm()
      onClose()
    } catch (err) {
      setError(err?.message || 'Action impossible.')
      setSaving(false)
    }
  }
  return (
    <Modal open onClose={onClose} maxWidth="max-w-md">
      <div className="p-6">
        <h3 className="text-xl font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>{title}</h3>
        <div className="mt-2 text-sm leading-relaxed text-ink-900/70">{children}</div>
        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
        <Footer onCancel={onClose} disabled={saving}>
          <button onClick={run} className={`h-12 w-full rounded-xl text-sm font-bold text-white transition ${danger ? 'bg-red-700 hover:bg-red-800' : 'bg-forest-800 hover:bg-forest-700'}`}>
            {saving ? 'Un instant…' : confirmLabel}
          </button>
        </Footer>
      </div>
    </Modal>
  )
}
