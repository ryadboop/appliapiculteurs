import { useEffect, useRef, useState } from 'react'

/** Largeur réelle du conteneur : le SVG est dessiné en pixels réels, donc les textes restent lisibles sur mobile. */
function useWidth(fallback = 640) {
  const ref = useRef(null)
  const [w, setW] = useState(fallback)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

// Palette : un seul hue pour la série principale, gris pour la référence,
// miel pour la mise en avant, rouge/vert/ambre réservés aux statuts.
export const C = {
  main: '#235c3c',
  mainSoft: '#8fb39d',
  ref: '#8a948d',
  accent: '#c9911f',
  grid: 'rgba(28,43,34,0.08)',
  text: 'rgba(28,43,34,0.55)',
  ok: '#2f6b46',
  soon: '#e3a83b',
  bad: '#dc2626',
}

export const short = (v) => (Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10} k€`.replace('.', ',') : `${Math.round(v)} €`)

/** Barres horizontales HTML : lisibles sur mobile, valeur toujours visible. */
export function HBars({ data, format = short, max, color = C.main, limit = 8 }) {
  const rows = data.slice(0, limit)
  const top = max ?? Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,8.5rem)_1fr_auto] items-center gap-3 sm:grid-cols-[minmax(0,11rem)_1fr_auto]">
          <span className="truncate text-sm text-ink-900/75" title={r.label}>{r.label}</span>
          <span className="h-2.5 rounded-full bg-forest-100/70">
            <span className="block h-full rounded-r-[4px] rounded-l-full" style={{ width: `${Math.max(2, (r.value / top) * 100)}%`, background: color }} />
          </span>
          <span className="text-right text-sm font-medium tabular-nums text-ink-900">{format(r.value)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Barres verticales SVG avec infobulle au survol / au toucher. */
export function VBars({ data, format = short, height = 200, highlightFirst = false }) {
  const [hover, setHover] = useState(null)
  const [ref, W] = useWidth()
  const H = height
  const pad = { l: 44, r: 8, t: 12, b: 28 }
  const top = Math.max(1, ...data.map((d) => d.value)) * 1.1
  const iw = W - pad.l - pad.r
  const step = iw / data.length
  const bw = Math.min(24, step * 0.6)
  const y = (v) => pad.t + (1 - v / top) * (H - pad.t - pad.b)
  const ticks = [0, 0.5, 1].map((f) => f * top)
  return (
    <div className="relative w-full min-w-0 overflow-hidden" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block" role="img" aria-label="Graphique en barres">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={C.grid} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={C.text}>{format(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = pad.l + step * i + step / 2
          const h = Math.max(0, H - pad.b - y(d.value))
          const fill = highlightFirst && i === 0 ? C.bad : d.color ?? C.main
          return (
            <g key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(hover === i ? null : i)}>
              <rect x={cx - step / 2} y={pad.t} width={step} height={H - pad.t - pad.b} fill="transparent" />
              {h > 0 && <path d={`M${cx - bw / 2},${H - pad.b} v${-Math.max(0, h - 4)} q0,-4 4,-4 h${bw - 8} q4,0 4,4 v${Math.max(0, h - 4)} z`} fill={fill} opacity={hover === null || hover === i ? 1 : 0.55} />}
              {(step >= 46 || i % 2 === 0) && <text x={cx} y={H - 9} textAnchor="middle" fontSize="11" fill={C.text}>{d.label}</text>}
            </g>
          )
        })}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-xl bg-forest-950 px-3 py-2 text-xs text-white shadow-lg"
          style={{ left: `${((pad.l + step * hover + step / 2) / W) * 100}%`, top: 0 }}
        >
          <p className="font-semibold">{data[hover].label}</p>
          <p>{format(data[hover].value)}</p>
          {data[hover].sub && <p className="opacity-70">{data[hover].sub}</p>}
        </div>
      )}
    </div>
  )
}

/** Courbes (1 à 3 séries) avec repère vertical + infobulle. La 1ʳᵉ série est remplie à 10 %. */
export function Lines({ labels, series, format = short, height = 230, markEvery = 1 }) {
  const [hover, setHover] = useState(null)
  const [ref, W] = useWidth()
  const H = height
  const pad = { l: 48, r: 12, t: 14, b: 28 }
  const all = series.flatMap((s) => s.values)
  const lo = Math.min(0, ...all)
  const hi = Math.max(1, ...all) * 1.08
  const x = (i) => pad.l + (i / Math.max(1, labels.length - 1)) * (W - pad.l - pad.r)
  const y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b)
  const path = (vals) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const ticks = [0, 0.5, 1].map((f) => lo + f * (hi - lo))
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    setHover(Math.max(0, Math.min(labels.length - 1, Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (labels.length - 1)))))
  }
  return (
    <div className="relative w-full min-w-0 overflow-hidden" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block touch-pan-y" role="img" aria-label="Graphique en courbes" onMouseMove={onMove} onMouseLeave={() => setHover(null)} onTouchStart={(e) => onMove(e.touches[0])} onTouchMove={(e) => onMove(e.touches[0])}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={C.grid} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={C.text}>{format(t)}</text>
          </g>
        ))}
        {labels.map((l, i) => (i % (W < 420 ? markEvery * 2 : markEvery) === 0) && (
          <text key={l + i} x={x(i)} y={H - 9} textAnchor="middle" fontSize="11" fill={C.text}>{l}</text>
        ))}
        <path d={`${path(series[0].values)} L${x(labels.length - 1)},${y(lo)} L${x(0)},${y(lo)} Z`} fill={series[0].color} opacity="0.1" />
        {series.map((s) => (
          <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '5 4' : undefined} />
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke={C.text} strokeDasharray="3 3" />
            {series.map((s) => (
              <circle key={s.name} cx={x(hover)} cy={y(s.values[hover])} r="4.5" fill={s.color} stroke="white" strokeWidth="2" />
            ))}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl bg-forest-950 px-3 py-2 text-xs text-white shadow-lg" style={{ left: `${Math.min(88, Math.max(12, (x(hover) / W) * 100))}%` }}>
          <p className="font-semibold">{labels[hover]}</p>
          {series.map((s) => (
            <p key={s.name}>
              <span className="mr-1.5 inline-block size-2 rounded-full align-middle" style={{ background: s.color }} />
              {s.name} : {format(s.values[hover])}
            </p>
          ))}
        </div>
      )}
      {series.length > 1 && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-900/70">
          {series.map((s) => (
            <li key={s.name} className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 rounded" style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Barre empilée horizontale (statuts) : segments séparés par 2 px, légende texte. */
export function StackBar({ segments }) {
  const total = segments.reduce((s, x) => s + x.value, 0)
  if (!total) return <div className="h-3 rounded-full bg-forest-100/70" />
  return (
    <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={segments.map((s) => `${s.label} : ${s.value}`).join(', ')}>
      {segments.filter((s) => s.value > 0).map((s) => (
        <span key={s.label} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} title={`${s.label} : ${s.value}`} />
      ))}
    </div>
  )
}
