import { Component } from 'react'

/** Évite l'écran blanc : affiche l'erreur et propose de repartir d'une version propre. */
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  reset = async () => {
    try {
      const regs = await navigator.serviceWorker?.getRegistrations?.()
      await Promise.all((regs || []).map((r) => r.unregister()))
      const keys = await caches?.keys?.()
      await Promise.all((keys || []).map((k) => caches.delete(k)))
    } catch {
      /* on recharge quand même */
    }
    window.location.reload()
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-cream-50 p-6 text-center">
        <h1 className="text-2xl font-semibold text-ink-900">Un souci d'affichage</h1>
        <p className="max-w-md text-sm text-ink-900/70">
          L'application n'a pas pu s'afficher. Recharge-la : cela efface l'ancienne version gardée en mémoire par le navigateur.
        </p>
        <button onClick={this.reset} className="h-12 rounded-2xl bg-forest-800 px-6 text-sm font-bold text-white">
          Recharger l'application
        </button>
        <p className="max-w-md break-words text-xs text-ink-900/50">{String(this.state.error?.message || this.state.error)}</p>
      </div>
    )
  }
}
