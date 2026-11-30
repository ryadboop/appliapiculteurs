import { useMemo, useState } from 'react'
import { useHives } from '../hooks/useHives'
import { useHiveVisits } from '../hooks/useHiveVisits'
import { useVisitPlans } from '../hooks/useVisitPlans'
import { PRICE_PER_HIVE, formatEuro } from '../lib/hives'
import {
  growthSeries,
  billingByQuarter,
  revenueByRegion,
  revenueByPlacement,
  revenueByClient,
  beekeeperStats,
  visitsPerMonth,
  simulate,
  requiredNewPerMonth,
  buildInsights,
} from '../lib/analytics'
import { HBars, VBars, Lines, StackBar, C, short } from '../components/charts'
import { AlertIcon, CheckIcon, TrendIcon } from '../components/icons'

function Card({ title, subtitle, children, className = '' }) {
  return (
    <section className={`glass-card min-w-0 rounded-3xl p-4 sm:p-6 ${className}`}>
      <h2 className="text-base font-semibold text-ink-900 sm:text-lg" style={{ fontFamily: 'var(--font-display)' }}>{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-ink-900/50">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Kpi({ label, value, hint, tone }) {
  return (
    <div className="glass-card rounded-2xl p-4">
      <p className="text-[11px] font-medium uppercase tracking-wider text-ink-900/45">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums sm:text-3xl ${tone ?? 'text-ink-900'}`} style={{ fontFamily: 'var(--font-display)' }}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-900/50">{hint}</p>}
    </div>
  )
}

function Slider({ label, value, onChange, min, max, step, format }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-sm font-medium text-ink-900/80">
        {label}
        <span className="text-base font-semibold tabular-nums text-forest-800">{format(value)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 h-8 w-full accent-[#235c3c]"
      />
    </label>
  )
}

const TONES = {
  bad: { icon: AlertIcon, box: 'border-red-200 bg-red-50/70', chip: 'text-red-600' },
  warn: { icon: AlertIcon, box: 'border-honey-400/60 bg-honey-100/50', chip: 'text-honey-600' },
  good: { icon: CheckIcon, box: 'border-forest-100 bg-forest-100/40', chip: 'text-forest-700' },
}

export default function AnalyticsPage() {
  const { hives, loading } = useHives()
  const { visits, lastVisitByHive } = useHiveVisits()
  const { planByHive } = useVisitPlans()

  // --- Simulateur ---
  const [mode, setMode] = useState('sim')
  const [renewal, setRenewal] = useState(80)
  const [newPerMonth, setNewPerMonth] = useState(2)
  const [price, setPrice] = useState(PRICE_PER_HIVE)
  const [target, setTarget] = useState(0)

  const data = useMemo(() => {
    const live = hives.filter((h) => h.status !== 'pending')
    const totalRevenue = hives.reduce((s, h) => s + (h.revenue ?? 0), 0)
    const totalHives = hives.reduce((s, h) => s + h.hiveCount, 0)
    const active = hives.filter((h) => h.status === 'active')
    const arr = active.reduce((s, h) => s + (h.revenue ?? 0), 0)
    const kpis = {
      totalRevenue,
      totalHives,
      arr,
      avgPrice: totalHives ? totalRevenue / totalHives : 0,
      clients: new Set(hives.map((h) => h.client.trim().toLowerCase())).size,
      tacitRevenue: hives.filter((h) => h.status === 'renewal').reduce((s, h) => s + (h.revenue ?? 0), 0),
      securedRevenue: hives.filter((h) => h.status === 'active').reduce((s, h) => s + (h.revenue ?? 0), 0),
    }
    const expiry = billingByQuarter(hives)
    const regions = revenueByRegion(hives)
    const clients = revenueByClient(hives)
    const bees = beekeeperStats(live, lastVisitByHive, planByHive)
    return {
      kpis,
      expiry,
      regions,
      clients,
      bees,
      placements: revenueByPlacement(hives),
      growth: growthSeries(hives),
      perMonth: visitsPerMonth(visits),
      insights: buildInsights({ hives, kpis, expiry, regions, clients, bees }),
    }
  }, [hives, visits, lastVisitByHive, planByHive])

  const base = useMemo(() => simulate(hives, { renewalRate: renewal / 100, newPerMonth: 0, price }), [hives, renewal, price])
  const scenario = useMemo(() => simulate(hives, { renewalRate: renewal / 100, newPerMonth, price }), [hives, renewal, newPerMonth, price])
  const goal = useMemo(
    () => (target > 0 ? requiredNewPerMonth(hives, { renewalRate: renewal / 100, price, target }) : null),
    [hives, renewal, price, target]
  )
  const end = scenario.values.at(-1)
  const baseEnd = base.values.at(-1)

  if (loading) return <main className="mx-auto max-w-6xl px-4 py-12 text-sm text-ink-900/40">Chargement…</main>

  const { kpis } = data
  const priceGap = kpis.avgPrice ? kpis.avgPrice / PRICE_PER_HIVE - 1 : 0

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-12">
      <h1 className="text-3xl font-semibold text-ink-900 md:text-4xl" style={{ fontFamily: 'var(--font-display)' }}>
        Analytics
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-900/50">
        Pour décider, pas pour compter : chaque bloc répond à une question (que renouveler ? où investir ? qui est en retard ?) et le simulateur teste tes hypothèses.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="CA contractualisé" value={formatEuro(kpis.totalRevenue)} hint="HT / an, tous contrats" />
        <Kpi label="Sécurisé (3 ans)" value={formatEuro(kpis.securedRevenue)} hint={`+ ${formatEuro(kpis.tacitRevenue)} en reconduction tacite`} />
        <Kpi label="Prix moyen / ruche" value={formatEuro(kpis.avgPrice)} hint={`${priceGap >= 0 ? '+' : ''}${Math.round(priceGap * 100)} % vs tarif ${formatEuro(PRICE_PER_HIVE)}`} tone={priceGap < -0.08 ? 'text-honey-600' : undefined} />
        <Kpi label="Ruches · clients" value={`${kpis.totalHives} · ${kpis.clients}`} hint={`${hives.length} ruchers`} />
      </div>

      {/* Constats & décisions */}
      <Card title="Constats & décisions possibles" subtitle="Générés automatiquement à partir de tes données." className="mt-5">
        {data.insights.length === 0 ? (
          <p className="text-sm text-ink-900/50">Pas assez de données pour émettre un constat.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {data.insights.map((i, k) => {
              const t = TONES[i.tone]
              const Icon = t.icon
              return (
                <li key={k} className={`rounded-2xl border p-4 ${t.box}`}>
                  <p className="flex gap-2 text-sm font-medium text-ink-900">
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${t.chip}`} />
                    {i.finding}
                  </p>
                  <p className="mt-1.5 pl-6 text-sm text-ink-900/65">
                    <span className="font-semibold text-forest-800">Décision : </span>
                    {i.decision}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {/* Simulateur */}
      <Card
        title="Simulateur : et si… ?"
        subtitle="CA annuel récurrent sur 12 mois. Passé les 3 ans, chaque anniversaire est un point de départ possible : le contrat est conservé à hauteur du taux de reconduction (valeur attendue)."
        className="mt-5"
      >
        <div className="mb-4 inline-flex rounded-2xl bg-forest-100/60 p-1">
          {[['sim', 'Tester une hypothèse'], ['goal', 'Viser un objectif']].map(([id, label]) => (
            <button key={id} onClick={() => setMode(id)} className={`h-10 rounded-xl px-4 text-sm font-medium transition ${mode === id ? 'bg-forest-800 text-white' : 'text-ink-900/60'}`}>
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,18rem)_1fr]">
          <div className="space-y-5">
            <Slider label="Taux de reconduction annuel" value={renewal} onChange={setRenewal} min={0} max={100} step={5} format={(v) => `${v} %`} />
            <Slider label="Prix par ruche (HT / an)" value={price} onChange={setPrice} min={800} max={2000} step={20} format={formatEuro} />
            {mode === 'sim' ? (
              <Slider label="Nouvelles ruches par mois" value={newPerMonth} onChange={setNewPerMonth} min={0} max={20} step={1} format={(v) => `${v}`} />
            ) : (
              <label className="block">
                <span className="text-sm font-medium text-ink-900/80">CA cible dans 12 mois (HT / an)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1000}
                  placeholder={String(Math.round(kpis.totalRevenue * 1.2 / 1000) * 1000)}
                  value={target || ''}
                  onChange={(e) => setTarget(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-2 h-12 w-full rounded-xl border border-forest-100 bg-cream-50 px-3.5 text-base text-ink-900 outline-none focus:ring-2 focus:ring-honey-400"
                />
              </label>
            )}
          </div>

          <div className="min-w-0">
            {mode === 'sim' ? (
              <>
                <div className="mb-3 grid grid-cols-2 gap-3">
                  <Kpi label="Dans 12 mois" value={formatEuro(end)} hint="Scénario" tone="text-forest-800" />
                  <Kpi label="Sans nouvelle vente" value={formatEuro(baseEnd)} hint={`Écart : ${end - baseEnd >= 0 ? '+' : ''}${formatEuro(end - baseEnd)}`} />
                </div>
                <Lines
                  labels={scenario.labels}
                  markEvery={3}
                  series={[
                    { name: 'Scénario', color: C.main, values: scenario.values },
                    { name: 'Sans nouvelle vente', color: C.ref, values: base.values, dashed: true },
                  ]}
                />
              </>
            ) : goal ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-forest-100 bg-forest-100/40 p-5">
                  <p className="text-sm text-ink-900/60">Pour atteindre {formatEuro(target)} dans 12 mois avec {renewal} % de reconduction :</p>
                  <p className="mt-2 text-3xl font-semibold text-forest-800" style={{ fontFamily: 'var(--font-display)' }}>
                    {goal.needed === 0 ? 'Déjà atteint' : `${Math.ceil(goal.needed * 10) / 10} ruches / mois`}
                  </p>
                  {goal.needed > 0 && (
                    <p className="mt-1 text-sm text-ink-900/60">
                      soit ≈ {Math.ceil(goal.needed * 12)} ruches vendues sur l'année, pour combler {formatEuro(goal.gap)}.
                    </p>
                  )}
                </div>
                <p className="text-xs text-ink-900/50">Sans vente, le CA serait de {formatEuro(goal.base)} dans 12 mois.</p>
              </div>
            ) : (
              <p className="rounded-2xl bg-cream-50 p-5 text-sm text-ink-900/50">Saisis un CA cible pour savoir combien de ruches il faut vendre chaque mois.</p>
            )}
          </div>
        </div>
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card title="Facturations à venir" subtitle="CA facturé à chaque anniversaire de contrat, par trimestre (12 prochains mois).">
          <VBars
            data={data.expiry.map((b) => ({ label: b.label, value: b.revenue, sub: `${b.hives} ruche${b.hives > 1 ? 's' : ''} · dont ${short(b.tacit)} en reconduction (résiliable)` }))}
          />
        </Card>
        <Card title="Croissance du parc" subtitle="Ruches installées (cumul) sur 24 mois.">
          <Lines labels={data.growth.labels} markEvery={4} format={(v) => `${Math.round(v)}`} series={[{ name: 'Ruches', color: C.main, values: data.growth.hivesCum }]} />
        </Card>
        <Card title="D'où vient le CA ?" subtitle="Par région.">
          <HBars data={data.regions} />
          <h3 className="mt-6 mb-3 text-sm font-semibold text-ink-900/70">Par type d'implantation</h3>
          <HBars data={data.placements} color={C.mainSoft} />
        </Card>
        <Card title="Dépendance clients" subtitle="Les 6 plus gros clients, en CA.">
          <HBars data={data.clients} limit={6} color={C.accent} />
          {kpis.totalRevenue > 0 && data.clients[0] && (
            <p className="mt-4 text-sm text-ink-900/60">
              Le n°1 pèse {Math.round((data.clients[0].value / kpis.totalRevenue) * 100)} % du CA.
            </p>
          )}
        </Card>
        <Card title="Passages par apiculteur" subtitle="Ruchers à jour, à faire bientôt, en retard.">
          <ul className="space-y-4">
            {data.bees.length === 0 && <li className="text-sm text-ink-900/50">Aucun rucher installé.</li>}
            {data.bees.map((b) => (
              <li key={b.name}>
                <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-medium text-ink-900">{b.name}</span>
                  <span className="shrink-0 text-xs text-ink-900/50">{b.sites} rucher{b.sites > 1 ? 's' : ''} · {b.hives} ruches</span>
                </div>
                <StackBar segments={[{ label: 'À jour', value: b.ok, color: C.ok }, { label: 'Bientôt', value: b.soon, color: C.soon }, { label: 'En retard', value: b.overdue, color: C.bad }]} />
                <p className="mt-1 text-xs text-ink-900/55">
                  {b.ok} à jour · {b.soon} bientôt · <span className={b.overdue ? 'font-semibold text-red-600' : ''}>{b.overdue} en retard</span>
                </p>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Passages validés par mois" subtitle="Activité terrain sur 6 mois.">
          <VBars data={data.perMonth} format={(v) => `${Math.round(v)}`} />
        </Card>
      </div>

      <p className="mt-6 flex items-center gap-2 text-xs text-ink-900/40">
        <TrendIcon className="h-3.5 w-3.5" /> Chiffres calculés en direct depuis la base ({short(kpis.totalRevenue)} de CA contractualisé).
      </p>
    </main>
  )
}
