// Statuts possibles d'un rucher.
export const HIVE_STATUS = {
  active: 'active',
  pending: 'pending',
  renewal: 'renewal',
}

export const statusLabel = {
  active: 'En cours',
  pending: 'À installer',
  renewal: 'Reconduction tacite',
  ended: 'Terminé',
}

export const PLACEMENTS = [
  { id: 'friche', label: 'Fareins', needsAddress: false },
  {
    id: 'site',
    label: 'Sur site',
    needsAddress: true,
    addressPlaceholder: '12 rue des Acacias, 69003 Lyon',
  },
  {
    id: 'partage',
    label: 'Rucher partagé',
    needsAddress: true,
    addressPlaceholder: 'Rucher des Dombes, 01330 Villars-les-Dombes',
  },
]

export const placementLabel = {
  friche: 'Fareins',
  site: 'Sur site',
  partage: 'Rucher partagé',
}

export const SHARE_ROLES = [
  { id: 'hote', label: 'Hôte' },
  { id: 'heberge', label: 'Hébergé' },
]

export const shareRoleLabel = {
  '': '',
  hote: 'Hôte',
  heberge: 'Hébergé',
}

export const REGIONS = [
  'Auvergne-Rhône-Alpes',
  'Occitanie',
  'Bretagne',
  'Nouvelle-Aquitaine',
  'Grand Est',
  "Provence-Alpes-Côte d'Azur",
]

export const FAREINS_SITE = 'Fareins (01)'
export const FAREINS_REGION = 'Auvergne-Rhône-Alpes'

/** Prix public d'une ruche : 1 440 € HT / an. */
export const PRICE_PER_HIVE = 1440

export function annualRevenue(hiveCount) {
  return hiveCount * PRICE_PER_HIVE
}

/** CA retenu : prix personnalisé s'il existe, sinon tarif de base. */
export function effectiveRevenue(hiveCount, price) {
  return price === null || price === undefined || Number.isNaN(price) ? annualRevenue(hiveCount) : price
}

/** Ruchers partagés hôtes pouvant héberger d'autres ruchers. */
export function sharedHosts(hives, excludeId) {
  return hives.filter((h) => h.placement === 'partage' && h.shareRole === 'hote' && h.id !== excludeId)
}

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

function today() {
  return new Date(Math.floor(Date.now() / DAY_MS) * DAY_MS)
}

/** Progression de l'engagement 3 ans, 0 → 1. */
export function engagementProgress(startDate, now = today()) {
  const start = new Date(startDate).getTime()
  const elapsed = now.getTime() - start
  return Math.min(1, Math.max(0, elapsed / (3 * YEAR_MS)))
}

export function monthsRemaining(startDate, now = today()) {
  const end = new Date(startDate).getTime() + 3 * YEAR_MS
  return Math.max(0, Math.round((end - now.getTime()) / (YEAR_MS / 12)))
}

/** Date de fin de l'engagement 3 ans. */
export function engagementEnd(startDate) {
  return new Date(new Date(startDate).getTime() + 3 * YEAR_MS)
}

export function engagementCompleted(startDate, now = today()) {
  return engagementEnd(startDate).getTime() <= now.getTime()
}

/** Statut calculé : à installer, en cours, ou renouvellement. */
export function computeStatus(startDate, now = today()) {
  if (new Date(startDate).getTime() > now.getTime()) return 'pending'
  return engagementCompleted(startDate, now) ? 'renewal' : 'active'
}

export function formatEuro(value) {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(value ?? 0)
}

/** Normalise une chaîne pour une recherche insensible aux accents/casse. */
export function normalizeSearch(text) {
  return (text ?? '')
    .toString()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

/** Un rucher correspond-il à la recherche (nom du rucher ou du client) ? */
export function hiveMatchesSearch(hive, query) {
  const q = normalizeSearch(query)
  if (!q) return true
  return normalizeSearch(hive.name).includes(q) || normalizeSearch(hive.client).includes(q) || normalizeSearch(hive.site).includes(q)
}

export function formatCoords(lat, lng) {
  if (lat == null || lng == null) return null
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`
}

/**
 * Passages mensuels : calcule la prochaine échéance (1 mois après le
 * dernier passage validé, ou après l'installation si jamais visité), et si
 * elle doit être signalée (rouge dans les 3 jours avant, ou en retard).
 */
export function nextVisitDue(lastVisitDate, hiveStartDate, now = today()) {
  const base = lastVisitDate ? new Date(lastVisitDate) : new Date(hiveStartDate)
  const due = new Date(base)
  due.setMonth(due.getMonth() + 1)
  const joursRestants = Math.round((due.getTime() - now.getTime()) / DAY_MS)
  return {
    dueDate: due,
    daysUntilDue: joursRestants,
    isDueSoon: joursRestants <= 3 && joursRestants >= 0,
    isOverdue: joursRestants < 0,
  }
}

/** Date locale (pas UTC) au format AAAA-MM-JJ — évite d'être décalé d'un jour la nuit. */
export function localISODate(d = new Date()) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** "12 déc." / "12 décembre 2026" à partir d'une date ISO ou d'un Date. */
export function formatDate(value, opts = { day: 'numeric', month: 'short' }) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString('fr-FR', opts)
}

export function formatDateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  return `${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}

/**
 * État d'un rucher vis-à-vis des passages mensuels.
 *   kind : 'pending' (pas encore installé) | 'overdue' | 'soon' | 'planned' | 'ok'
 *   Le plan (date prévue par l'apiculteur) est ignoré s'il est déjà passé.
 */
export function visitState(hive, lastVisit, plan, now = today()) {
  if (hive.status === 'pending') {
    return { kind: 'pending', daysUntilDue: Infinity, dueDate: null, plannedDate: null, label: 'Pas encore installé' }
  }
  const due = nextVisitDue(lastVisit?.visitedAt, hive.startDate, now)
  const plannedDate = plan?.plannedDate && plan.plannedDate >= localISODate(now) ? plan.plannedDate : null
  let kind = 'ok'
  let label = `Prochain passage vers le ${formatDate(due.dueDate)}`
  if (due.isOverdue) {
    kind = 'overdue'
    label = `En retard de ${Math.abs(due.daysUntilDue)} jour${Math.abs(due.daysUntilDue) > 1 ? 's' : ''}`
  } else if (due.isDueSoon) {
    kind = 'soon'
    label = due.daysUntilDue === 0 ? "À faire aujourd'hui" : `À faire d'ici ${due.daysUntilDue} jour${due.daysUntilDue > 1 ? 's' : ''}`
  } else if (plannedDate) {
    kind = 'planned'
    label = `Planifié le ${formatDate(plannedDate)}`
  }
  return { kind, daysUntilDue: due.daysUntilDue, dueDate: due.dueDate, plannedDate, label }
}

export const VISIT_KIND_ORDER = { overdue: 0, soon: 1, planned: 2, ok: 3, pending: 4 }

/** Prochain anniversaire du contrat (= prochaine facturation annuelle), strictement après `now`. */
export function nextAnniversary(startDate, now = today()) {
  const start = new Date(startDate)
  let n = 1
  let d = new Date(start.getFullYear() + n, start.getMonth(), start.getDate())
  while (d <= now) {
    n += 1
    d = new Date(start.getFullYear() + n, start.getMonth(), start.getDate())
  }
  return d
}

/** Libellé de la jauge d'engagement : mois restants, ou reconduction tacite une fois les 3 ans passés. */
export function engagementLabel(hive) {
  if (hive.status === 'ended') return 'Contrat terminé'
  if (hive.status === 'renewal') {
    return `Reconduction tacite · prochaine facturation le ${nextAnniversary(hive.startDate).toLocaleDateString('fr-FR')}`
  }
  return `${monthsRemaining(hive.startDate)} mois restants`
}

/** "6 mois restants", "2 ans 11 mois restants". */
export function formatRemaining(startDate, now = today()) {
  const months = monthsRemaining(startDate, now)
  if (months < 12) return `${months} mois restants`
  const y = Math.floor(months / 12)
  const m = months % 12
  return `${y} an${y > 1 ? 's' : ''}${m ? ` ${m} mois` : ''} restants`
}
