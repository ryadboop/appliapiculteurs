import { PRICE_PER_HIVE, localISODate } from './hives'

/**
 * Règles de facturation (modèle « à terme échu ») :
 *  - un contrat est facturé à chaque date anniversaire de son début : 1re, 2e, 3e année d'engagement,
 *    puis chaque année de reconduction tacite ;
 *  - arrêt après les 3 ans : la dernière échéance est celle de la date de fin de service,
 *    plus rien après ;
 *  - arrêt pendant les 3 ans : le solde des échéances restantes est facturé en une fois
 *    (ligne « Solde de résiliation ») et remplace les échéances annuelles à venir.
 */

/** Les échéances antérieures à cette date ne sont pas suivies : elles ne comptent jamais comme « en retard ». */
export const BILLING_TRACKING_START = '2026-12-01'

const iso = (d) => localISODate(d)
const parse = (s) => {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1)
export const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1)
export const sameMonth = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()

/** Revenu annuel d'un contrat : prix négocié, sinon tarif de base. */
export function contractAnnual(c) {
  if (c.revenue != null) return c.revenue
  return null
}

/** Date anniversaire n (n ≥ 1) du contrat. */
export function anniversary(startDate, n) {
  const s = parse(startDate)
  return new Date(s.getFullYear() + n, s.getMonth(), s.getDate())
}

export function ordinalLabel(n) {
  if (n <= 3) return `${n === 1 ? '1re' : `${n}ᵉ`} échéance`
  return 'Reconduction tacite'
}

/** Échéances annuelles d'un contrat (hors solde de résiliation) qui doivent exister. */
function annualDueDates(c, upTo) {
  const out = []
  const start = parse(c.startDate)
  const early = c.terminationBalance != null // arrêt anticipé avec solde
  const cutoff = early ? parse(c.terminationRequestedOn) : c.serviceEndDate ? parse(c.serviceEndDate) : null
  for (let n = 1; n < 60; n++) {
    const d = anniversary(c.startDate, n)
    if (d > upTo) break
    if (cutoff && d > cutoff) break
    if (start > d) continue
    out.push({ n, date: d })
  }
  return out
}

/** Toutes les échéances (annuelles + solde) d'un contrat dont la date tombe avant `upTo`. */
export function contractDues(c, upTo) {
  const items = annualDueDates(c, upTo).map(({ n, date }) => ({ kind: 'annual', n, date: iso(date) }))
  if (c.terminationBalance != null && c.terminationBalance > 0 && c.terminationBalanceDue) {
    const d = parse(c.terminationBalanceDue)
    if (d <= upTo) items.push({ kind: 'termination', n: 0, date: iso(d) })
  }
  return items
}

/** Prochaine facturation d'un contrat (date ISO) ou null s'il n'y en a plus. */
export function nextBilling(c, now = new Date()) {
  const today = parse(iso(now))
  if (c.status === 'ended') return null
  const far = new Date(today.getFullYear() + 80, 0, 1)
  const all = contractDues(c, far)
  const upcoming = all.filter((d) => parse(d.date) >= today).sort((a, b) => (a.date < b.date ? -1 : 1))
  return upcoming[0]?.date ?? null
}

/** Clé qui identifie une échéance (et sa validation). */
export const dueKey = (hiveId, contractId, kind, date) => `${hiveId}|${contractId ?? ''}|${kind}|${date}`

/**
 * Toutes les échéances d'un mois, avec l'état de validation.
 * hives : fiches (avec .contracts) ; events : lignes billing_events non annulées.
 */
export function itemsForRange(hives, events, from, to, now = new Date()) {
  const byKey = new Map(events.map((e) => [dueKey(e.hiveId, e.contractId, e.kind, e.dueDate), e]))
  const monthStart = startOfMonth(now)
  const items = []
  for (const hive of hives) {
    for (const c of hive.contracts) {
      if (parse(c.startDate) > to) continue
      for (const d of contractDues(c, to)) {
        const date = parse(d.date)
        if (date < from) continue
        const event = byKey.get(dueKey(hive.id, c.id, d.kind, d.date)) ?? null
        const tracked = d.date >= BILLING_TRACKING_START
        const status = event ? 'done' : tracked && date < monthStart ? 'late' : 'todo'
        const amount = d.kind === 'termination' ? c.terminationBalance : contractAnnual(c)
        items.push({
          key: dueKey(hive.id, c.id, d.kind, d.date),
          hive,
          contract: c,
          kind: d.kind,
          n: d.n,
          dueDate: d.date,
          amount: amount ?? 0,
          event,
          status,
        })
      }
    }
  }
  return items.sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : a.hive.name.localeCompare(b.hive.name)))
}

/** Échéances en retard : non validées, suivies, antérieures au mois en cours. */
export function lateItems(hives, events, now = new Date()) {
  const from = parse(BILLING_TRACKING_START)
  const to = new Date(startOfMonth(now).getTime() - 1)
  if (to < from) return []
  return itemsForRange(hives, events, from, to, now).filter((i) => i.status === 'late')
}

/** Solde proposé pour un arrêt anticipé : échéances annuelles restantes jusqu'à la fin des 3 ans. */
export function earlyBalance(c, requestedOn = new Date()) {
  const req = parse(iso(requestedOn))
  let remaining = 0
  for (let n = 1; n <= 3; n++) if (anniversary(c.startDate, n) > req) remaining += 1
  const annual = contractAnnual(c) ?? c.hiveCount * PRICE_PER_HIVE
  return { remaining, annual, total: remaining * annual }
}

export function lastDayOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0)
}

export const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
export const monthTitle = (d) => `${MONTHS_LONG[d.getMonth()].replace(/^./, (c) => c.toUpperCase())} ${d.getFullYear()}`
