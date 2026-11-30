import { useState } from 'react'
import { motion } from 'framer-motion'
import Modal from './Modal'
import { CameraIcon, ClockIcon, HexIcon, CalendarPlusIcon, PencilIcon, AlertIcon } from './icons'
import { formatDateTime, localISODate } from '../lib/hives'

const TONES = {
  overdue: { chip: 'bg-red-50 text-red-600', border: '1px solid rgba(220,38,38,0.35)' },
  soon: { chip: 'bg-honey-100 text-honey-600', border: '1px solid rgba(245,158,11,0.45)' },
  planned: { chip: 'bg-forest-100 text-forest-800', border: undefined },
  ok: { chip: 'bg-cream-50 text-ink-900/55', border: undefined },
  pending: { chip: 'bg-cream-50 text-ink-900/40', border: undefined },
}

/** Carte d'un rucher : état du passage, dernière photo, actions (valider / planifier). */
export function VisitCard({ hive, state, lastVisit, showBeekeeper, onLog, onPlan, onEditVisit }) {
  const tone = TONES[state.kind]
  const urgent = state.kind === 'overdue' || state.kind === 'soon'
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card rounded-3xl p-4 sm:p-5"
      style={tone.border ? { border: tone.border } : undefined}
    >
      <div className="flex items-start gap-3 sm:gap-4">
        {lastVisit?.photoUrl ? (
          <img src={lastVisit.photoUrl} alt={`Dernière photo de ${hive.name}`} loading="lazy" className="size-16 sm:size-20 rounded-2xl object-cover shrink-0" />
        ) : (
          <div className="size-16 sm:size-20 rounded-2xl bg-forest-100 text-forest-800 flex items-center justify-center shrink-0">
            <HexIcon className="w-7 h-7" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink-900 truncate">{hive.name}</p>
          <p className="text-xs text-ink-900/50 truncate">
            {hive.client}
            {hive.site && ` · ${hive.site}`}
            {showBeekeeper && ` · ${hive.beekeeperName || 'Non assigné'}`}
          </p>
          <span className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tone.chip}`}>
            {urgent && <AlertIcon className="w-3.5 h-3.5" />}
            {state.label}
          </span>
          <p className="mt-1.5 text-xs text-ink-900/50">
            {lastVisit ? (
              <>
                Dernier passage : {formatDateTime(lastVisit.visitedAt)}
                {onEditVisit && (
                  <button onClick={() => onEditVisit(lastVisit)} className="ml-2 inline-flex items-center gap-1 text-forest-700 hover:underline">
                    <PencilIcon className="w-3 h-3" /> corriger
                  </button>
                )}
              </>
            ) : (
              'Aucun passage enregistré'
            )}
          </p>
          {lastVisit?.note && <p className="mt-1 text-xs text-ink-900/60 line-clamp-2">« {lastVisit.note} »</p>}
        </div>
      </div>

      {state.kind !== 'pending' && (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <button
            onClick={onPlan}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-forest-100 bg-white px-4 text-sm font-medium text-forest-800 hover:bg-cream-50 transition"
          >
            <CalendarPlusIcon className="w-4 h-4" />
            {state.plannedDate ? 'Changer la date' : 'Planifier'}
          </button>
          <button
            onClick={onLog}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-forest-800 px-4 text-sm font-medium text-white hover:bg-forest-700 transition"
          >
            <CameraIcon className="w-4 h-4" />
            Valider le passage
          </button>
        </div>
      )}
    </motion.div>
  )
}

/** Choix de la date de passage prévue. */
export function PlanModal({ hive, currentDate, onClose, onSave, onClear }) {
  const [date, setDate] = useState(currentDate || localISODate())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const run = async (fn) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      onClose()
    } catch (e) {
      setError(e.message || "Impossible d'enregistrer la date.")
      setBusy(false)
    }
  }
  return (
    <Modal open onClose={onClose} maxWidth="max-w-sm">
      <div className="p-6">
        <h3 className="text-lg font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>
          Prévoir un passage
        </h3>
        <p className="text-sm text-ink-900/50 mt-0.5">{hive.name}</p>
        <label className="mt-5 block text-sm font-medium text-ink-900/80 mb-1.5">Date prévue</label>
        <input
          type="date"
          value={date}
          min={localISODate()}
          onChange={(e) => setDate(e.target.value)}
          className="h-12 w-full rounded-xl border border-forest-100 bg-cream-50 px-3.5 text-base text-ink-900 outline-none focus:ring-2 focus:ring-honey-400"
        />
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          {currentDate && (
            <button disabled={busy} onClick={() => run(onClear)} className="mr-auto rounded-xl px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition">
              Retirer la date
            </button>
          )}
          <button onClick={onClose} className="rounded-xl px-4 py-2 text-sm font-medium text-ink-900/60 hover:bg-cream-50 transition">
            Annuler
          </button>
          <button
            disabled={busy || !date}
            onClick={() => run(() => onSave(date))}
            className="rounded-xl bg-forest-800 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-700 transition disabled:opacity-50"
          >
            Enregistrer
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** Corrige commentaire / photo d'un passage existant (la date reste celle d'origine). */
export function EditVisitModal({ visit, hive, onClose, onSubmit }) {
  const [note, setNote] = useState(visit.note || '')
  const [photoFile, setPhotoFile] = useState(null)
  const [preview, setPreview] = useState(visit.photoUrl)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const submit = async (e) => {
    e.preventDefault()
    if (!note.trim()) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit(visit, { note, photoFile })
      onClose()
    } catch (err) {
      setError(err.message || 'Modification impossible.')
      setBusy(false)
    }
  }
  return (
    <Modal open onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={submit} className="p-6">
        <h3 className="text-lg font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>
          Corriger le passage
        </h3>
        <p className="text-sm text-ink-900/50 mt-0.5">
          {hive?.name} · {formatDateTime(visit.visitedAt)}
        </p>
        <div className="mt-5 space-y-4">
          {preview && <img src={preview} alt="" className="w-full h-44 object-cover rounded-xl" />}
          <label className="flex items-center justify-center gap-2 h-12 rounded-xl border-2 border-dashed border-forest-100 text-sm text-ink-900/60 cursor-pointer hover:border-honey-400 transition">
            <CameraIcon className="w-5 h-5" />
            Remplacer la photo
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) {
                  setPhotoFile(f)
                  setPreview(URL.createObjectURL(f))
                }
              }}
            />
          </label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            required
            className="w-full rounded-xl border border-forest-100 bg-cream-50 px-3.5 py-2.5 text-sm text-ink-900 outline-none focus:ring-2 focus:ring-honey-400 resize-none"
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm font-medium text-ink-900/60 hover:bg-cream-50 transition">
            Annuler
          </button>
          <button disabled={busy || !note.trim()} className="rounded-xl bg-forest-800 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-700 transition disabled:opacity-50">
            {busy ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** Validation d'un passage : photo + commentaire obligatoires, date/heure automatiques. */
export function LogVisitModal({ hive, beekeeperId, onClose, onSubmit }) {
  const [photoFile, setPhotoFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const canSubmit = Boolean(photoFile) && note.trim().length > 0 && !submitting

  const onPickPhoto = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoFile(file)
    setPreview(URL.createObjectURL(file))
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!canSubmit) return
    setSubmitting(true)
    setError(null)
    try {
      await onSubmit({ hiveId: hive.id, beekeeperId, photoFile, note })
    } catch (err) {
      setError(err.message || "Impossible d'enregistrer ce passage.")
      setSubmitting(false)
    }
  }

  return (
    <Modal open onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={submit} className="p-6">
        <h3 className="text-lg font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>
          Passage · {hive.name}
        </h3>
        <p className="text-sm text-ink-900/50 mt-0.5">
          {hive.client} · {hive.site}
        </p>

        <div className="mt-5 space-y-4">
          <div className="rounded-xl bg-cream-50 border border-forest-100 px-3.5 py-2.5 text-xs text-ink-900/50 flex items-center gap-2">
            <ClockIcon className="w-4 h-4 text-forest-700 shrink-0" />
            La date et l'heure du passage seront enregistrées automatiquement à la validation.
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-900/80 mb-1.5">Photo de la ruche (obligatoire)</label>
            {preview ? (
              <div className="relative">
                <img src={preview} alt="Aperçu" className="w-full h-40 object-cover rounded-xl" />
                <button
                  type="button"
                  onClick={() => {
                    setPhotoFile(null)
                    setPreview(null)
                  }}
                  className="absolute top-2 right-2 rounded-lg bg-black/60 text-white text-xs px-2 py-1"
                >
                  Retirer
                </button>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 h-24 rounded-xl border-2 border-dashed border-forest-100 text-sm text-ink-900/50 cursor-pointer hover:border-honey-400 transition">
                <CameraIcon className="w-5 h-5" />
                Prendre ou ajouter une photo
                <input type="file" accept="image/*" capture="environment" onChange={onPickPhoto} className="hidden" />
              </label>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-900/80 mb-1.5">Commentaire sur la ruche (obligatoire)</label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              required
              placeholder="État de la ruche, observations…"
              className="w-full rounded-xl border border-forest-100 bg-cream-50 px-3.5 py-2.5 text-sm text-ink-900 outline-none focus:ring-2 focus:ring-honey-400 focus:border-honey-400 transition resize-none"
            />
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 mt-6">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm font-medium text-ink-900/60 hover:bg-cream-50 transition">
            Annuler
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="rounded-xl bg-forest-800 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-700 transition disabled:opacity-50"
          >
            {submitting ? 'Enregistrement…' : 'Valider le passage'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
