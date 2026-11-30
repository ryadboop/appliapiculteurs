import { PRICE_PER_HIVE, engagementEnd, nextAnniversary, visitState, placementLabel, formatEuro } from './hives'

const MONTHS_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

export function monthLabel(d, withYear = false) {
  return `${MONTHS_FR[d.getMonth()]}${withYear ? ` ${String(d.getFullYear()).slice(2)}` : ''}`
}
const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1)
const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1)
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0)

/** Cumul des ruches posées, mois par mois (24 derniers mois). */
export function growthSeries(hives, now = new Date(), months = 24) {
  const labels = []
  const hivesCum = []
  const revCum = []
  for (let i = months - 1; i >= 0; i--) {
    const m = addMonths(startOfMonth(now), -i)
    const end = addMonths(m, 1)
    const started = hives.filter((h) => new Date(h.startDate) < end)
    labels.push(monthLabel(m, true))
    hivesCum.push(sum(started, (h) => h.hiveCount))
    revCum.push(sum(started, (h) => h.revenue ?? 0))
  }
  return { labels, hivesCum, revCum }
}

/**
 * Facturations à venir : chaque contrat est facturé 1 an à chaque anniversaire de
 * sa date de début. Passé les 3 ans d'engagement, il se reconduit tacitement d'un an
 * tant que le client ne résilie pas. On range le CA par trimestre du prochain anniversaire
 * (4 trimestres) et on isole la part « reconduction » (client libre de partir).
 */
export function billingByQuarter(hives, now = new Date()) {
  const q0 = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1)
  const buckets = []
  for (let i = 0; i < 4; i++) {
    const d = addMonths(q0, i * 3)
    buckets.push({ label: `T${Math.floor(d.getMonth() / 3) + 1} ${String(d.getFullYear()).slice(2)}`, revenue: 0, tacit: 0, hives: 0 })
  }
  for (const h of hives) {
    if (new Date(h.startDate) > now) continue
    const next = nextAnniversary(h.startDate, now)
    const idx = Math.floor(((next.getFullYear() - q0.getFullYear()) * 12 + next.getMonth() - q0.getMonth()) / 3)
    const b = buckets[idx]
    if (!b) continue
    const rev = h.revenue ?? 0
    b.revenue += rev
    b.hives += h.hiveCount
    // à cet anniversaire, le client est libre de partir si l'engagement initial est terminé
    if (next >= engagementEnd(h.startDate)) b.tacit += rev
  }
  return buckets
}

function groupSum(hives, keyFn, valueFn) {
  const map = new Map()
  for (const h of hives) {
    const k = keyFn(h) || 'Non renseigné'
    map.set(k, (map.get(k) ?? 0) + valueFn(h))
  }
  return [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)
}

export const revenueByRegion = (hives) => groupSum(hives, (h) => h.region, (h) => h.revenue ?? 0)
export const revenueByPlacement = (hives) => groupSum(hives, (h) => placementLabel[h.placement] ?? h.placement, (h) => h.revenue ?? 0)
export const revenueByClient = (hives) => groupSum(hives, (h) => h.client.trim(), (h) => h.revenue ?? 0)

/** Charge et conformité des passages par apiculteur. */
export function beekeeperStats(hives, lastVisitByHive, planByHive) {
  const map = new Map()
  for (const h of hives) {
    const key = h.beekeeperName || 'Non assigné'
    const row = map.get(key) ?? { name: key, hives: 0, sites: 0, ok: 0, soon: 0, overdue: 0, pending: 0 }
    const st = visitState(h, lastVisitByHive[h.id], planByHive[h.id])
    row.sites += 1
    row.hives += h.hiveCount
    if (st.kind === 'overdue') row.overdue += 1
    else if (st.kind === 'soon') row.soon += 1
    else if (st.kind === 'pending') row.pending += 1
    else row.ok += 1
    map.set(key, row)
  }
  return [...map.values()].sort((a, b) => b.sites - a.sites)
}

/** Passages validés par mois (6 derniers mois). */
export function visitsPerMonth(visits, now = new Date(), months = 6) {
  const out = []
  for (let i = months - 1; i >= 0; i--) {
    const m = addMonths(startOfMonth(now), -i)
    const n = addMonths(m, 1)
    out.push({ label: monthLabel(m), value: visits.filter((v) => new Date(v.visitedAt) >= m && new Date(v.visitedAt) < n).length })
  }
  return out
}

/**
 * Simulateur de CA annuel récurrent sur 12 mois.
 *  - un contrat démarré compte pour son CA annuel (engagement 3 ans, puis reconduction tacite d'un an) ;
 *  - à chaque anniversaire où le client est libre de partir (à partir de la fin des 3 ans),
 *    il est conservé avec la probabilité `renewalRate` (valeur attendue) ;
 *  - chaque mois, `newPerMonth` ruches nouvelles s'ajoutent au prix `price`.
 */
export function simulate(hives, { renewalRate, newPerMonth, price }, now = new Date(), months = 12) {
  const labels = []
  const values = []
  for (let i = 0; i <= months; i++) {
    const t = i === 0 ? now : addMonths(startOfMonth(now), i)
    let arr = 0
    for (const h of hives) {
      const start = new Date(h.startDate)
      if (start > t) continue
      const free = engagementEnd(h.startDate)
      let k = 0
      for (let n = 3; n < 40; n++) {
        const a = new Date(start.getFullYear() + n, start.getMonth(), start.getDate())
        if (a > t) break
        if (a > now && a >= free) k += 1
      }
      arr += (h.revenue ?? 0) * Math.pow(renewalRate, k)
    }
    arr += newPerMonth * i * price
    labels.push(i === 0 ? "Aujourd'hui" : monthLabel(t, true))
    values.push(Math.round(arr))
  }
  return { labels, values }
}

/** Nouvelles ruches / mois nécessaires pour atteindre un CA cible à 12 mois. */
export function requiredNewPerMonth(hives, { renewalRate, price, target }, now = new Date()) {
  const base = simulate(hives, { renewalRate, newPerMonth: 0, price }, now).values.at(-1)
  const gap = target - base
  return { base, gap, needed: gap <= 0 ? 0 : gap / (12 * price) }
}

/** Constats automatiques + décision possible. tone : bad | warn | good */
export function buildInsights({ kpis, expiry, regions, clients, bees }) {
  const out = []
  const pct = (x) => `${Math.round(x * 100)} %`

  const next12 = expiry.reduce((s, b) => s + b.revenue, 0)
  const tacit12 = expiry.reduce((s, b) => s + b.tacit, 0)
  if (kpis.tacitRevenue > 0)
    out.push({
      tone: 'warn',
      finding: `${formatEuro(kpis.tacitRevenue)} de CA (${pct(kpis.tacitRevenue / Math.max(1, kpis.totalRevenue))}) est en reconduction tacite : le client peut résilier à chaque anniversaire.`,
      decision: 'Prévoir un point de contact ~2 mois avant chaque anniversaire pour sécuriser la reconduction (bilan de la saison, miel, photos).',
    })
  if (next12 > 0)
    out.push({
      tone: 'good',
      finding: `${formatEuro(next12)} seront facturés d'ici 12 mois aux anniversaires${tacit12 ? `, dont ${formatEuro(tacit12)} en reconduction` : ''}.`,
      decision: 'Utile pour ta trésorerie prévisionnelle ; les trimestres les plus chargés demandent de la relance en amont.',
    })

  if (clients.length > 1 && kpis.totalRevenue > 0) {
    const share = clients[0].value / kpis.totalRevenue
    if (share > 0.25)
      out.push({
        tone: 'warn',
        finding: `${clients[0].label} représente ${pct(share)} du CA.`,
        decision: 'Dépendance élevée : prioriser la prospection de nouveaux clients pour diluer ce risque.',
      })
  }
  if (regions.length > 1 && kpis.totalRevenue > 0) {
    const share = regions[0].value / kpis.totalRevenue
    if (share > 0.6)
      out.push({
        tone: 'warn',
        finding: `${pct(share)} du CA est concentré en ${regions[0].label}.`,
        decision: 'Cibler une 2ᵉ région pour réduire le risque logistique et ouvrir de nouveaux marchés.',
      })
  }
  if (kpis.avgPrice > 0 && kpis.avgPrice < PRICE_PER_HIVE * 0.92)
    out.push({
      tone: 'warn',
      finding: `Prix moyen réel de ${formatEuro(kpis.avgPrice)} par ruche, soit ${pct(1 - kpis.avgPrice / PRICE_PER_HIVE)} sous le tarif public de ${formatEuro(PRICE_PER_HIVE)}.`,
      decision: 'Encadrer les remises (palier de validation) ou compenser par du volume.',
    })

  const late = bees.reduce((s, b) => s + b.overdue, 0)
  if (late > 0) {
    const worst = [...bees].sort((a, b) => b.overdue - a.overdue)[0]
    out.push({
      tone: 'bad',
      finding: `${late} rucher${late > 1 ? 's' : ''} en retard de passage${worst.overdue > 0 ? ` (surtout ${worst.name} : ${worst.overdue})` : ''}.`,
      decision: 'Contacter les apiculteurs concernés ou réaffecter les ruchers pour tenir le passage mensuel promis aux clients.',
    })
  } else if (bees.length)
    out.push({ tone: 'good', finding: 'Tous les passages sont à jour.', decision: 'Rien à corriger : conserver ce rythme.' })

  const unassigned = bees.find((b) => b.name === 'Non assigné')
  if (unassigned && unassigned.sites > 0)
    out.push({
      tone: 'warn',
      finding: `${unassigned.sites} rucher${unassigned.sites > 1 ? 's' : ''} sans apiculteur assigné.`,
      decision: 'Assigner un apiculteur : sans lui, aucun passage ne peut être suivi.',
    })
  const real = bees.filter((b) => b.name !== 'Non assigné')
  if (real.length > 1) {
    const avg = sum(real, (b) => b.sites) / real.length
    const max = real[0]
    if (max.sites > avg * 1.5 && max.sites - avg >= 3)
      out.push({
        tone: 'warn',
        finding: `${max.name} gère ${max.sites} ruchers contre ${avg.toFixed(1)} en moyenne.`,
        decision: 'Rééquilibrer la charge ou recruter avant la prochaine vague d\'installations.',
      })
  }
  return out
}
