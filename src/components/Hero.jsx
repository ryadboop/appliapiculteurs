import { useId } from 'react'

/** Motif d'alvéoles discret, estompé vers la gauche. */
export function HoneycombPattern({ className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      style={{ WebkitMaskImage: 'linear-gradient(100deg, transparent 35%, #000 95%)', maskImage: 'linear-gradient(100deg, transparent 35%, #000 95%)' }}>
      <defs>
        <pattern id={id} width="28" height="49" patternUnits="userSpaceOnUse" patternTransform="scale(1.8)">
          <path fillRule="evenodd" fill="#fff" fillOpacity=".07" d="M13.99 9.25l13 7.5v15l-13 7.5L1 31.75v-15l12.99-7.5zM3 17.9v12.7l10.99 6.34 11-6.35V17.9l-11-6.34L3 17.9zM0 15l12.98-7.5V0h-2v6.35L0 12.69v2.3zm0 18.5L12.98 41v8h-2v-6.85L0 35.81v-2.3zM15 0v7.5L27.99 15H28v-2.31h-.01L17 6.35V0h-2zm0 49v-8l12.99-7.5H28v2.31h-.01L17 42.15V49h-2z" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}

/** Bandeau vert de page : titre, sous-titre, actions, contenu libre (chiffres clés…). */
export default function Hero({ title, subtitle, actions, children, className = '' }) {
  return (
    <header className={`hero-bg relative overflow-hidden rounded-3xl px-5 pb-6 pt-6 text-white sm:px-8 sm:pt-8 ${className}`}>
      <HoneycombPattern />
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold text-white md:text-4xl" style={{ fontFamily: 'var(--font-display)' }}>{title}</h1>
          {subtitle && <p className="mt-1.5 max-w-xl text-sm text-white/85">{subtitle}</p>}
        </div>
        {actions && <div className="flex w-full items-center gap-2 sm:w-auto">{actions}</div>}
      </div>
      {children && <div className="relative mt-5">{children}</div>}
    </header>
  )
}

/** Hexagone portant un chiffre ou une icône. */
export function HexBadge({ children, size = 44, tone = 'ok', className = '' }) {
  const tones = {
    ok: 'bg-forest-100 text-forest-800',
    warn: 'bg-honey-100 text-honey-600',
    late: 'bg-red-50 text-red-700',
    glass: 'bg-white/20 text-white',
  }
  return (
    <span className={`hex inline-flex shrink-0 items-center justify-center font-semibold ${tones[tone]} ${className}`}
      style={{ width: size, height: Math.round(size * 0.866), fontFamily: 'var(--font-display)', fontSize: Math.round(size * 0.38) }}>
      {children}
    </span>
  )
}

/** Chiffre clé affiché dans un bandeau. */
export function HeroStat({ value, label }) {
  return (
    <div className="min-w-0">
      <div className="text-2xl font-semibold leading-tight sm:text-3xl" style={{ fontFamily: 'var(--font-display)' }}>{value}</div>
      <div className="text-xs text-white/85">{label}</div>
    </div>
  )
}
