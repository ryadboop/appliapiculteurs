import { useState } from 'react'
import { useAccounts } from '../hooks/useAccounts'
import { useAuth } from '../hooks/useAuth'

/**
 * Comptes de connexion : rattache chaque compte au nom d'un apiculteur déjà
 * saisi dans l'appli, et donne/retire le rôle admin. Les comptes eux-mêmes se
 * créent dans Supabase (Authentication → Users → Add user).
 */
export default function AccountsPanel({ beekeepers, onChanged }) {
  const { user } = useAuth()
  const { accounts, loading, error, setAdmin, linkBeekeeper } = useAccounts()
  const [busy, setBusy] = useState(null)
  const [msg, setMsg] = useState(null)

  const run = async (key, fn) => {
    setBusy(key)
    setMsg(null)
    try {
      await fn()
      onChanged?.()
    } catch (e) {
      setMsg(e.message || 'Action impossible.')
    } finally {
      setBusy(null)
    }
  }

  const onLink = (account, beekeeperId) =>
    run(account.userId, async () => {
      if (beekeeperId) await linkBeekeeper(beekeeperId, account.userId)
      else if (account.beekeeperId) await linkBeekeeper(account.beekeeperId, null)
    })

  return (
    <section className="glass-card mt-5 rounded-3xl p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>
        Comptes &amp; accès
      </h2>
      <p className="mt-1 text-sm text-ink-900/50">
        Rattache chaque compte au nom d'un apiculteur : il verra alors « Mes ruches » avec ses ruchers. Un compte{' '}
        <strong>Admin</strong> a accès à tout. Pour créer un nouveau compte : Supabase → Authentication → Users → Add user.
      </p>

      {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>}
      {msg && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600">{msg}</p>}

      <div className="mt-4 divide-y divide-forest-800/8 rounded-2xl border border-forest-800/10">
        {loading && <p className="px-4 py-6 text-center text-sm text-ink-900/40">Chargement…</p>}
        {accounts.map((a) => {
          const me = a.userId === user?.id
          const taken = new Set(accounts.filter((x) => x.beekeeperId && x.userId !== a.userId).map((x) => x.beekeeperId))
          return (
            <div key={a.userId} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink-900">
                  {a.email}
                  {me && <span className="ml-2 text-xs text-ink-900/40">(toi)</span>}
                </p>
                <p className="text-xs text-ink-900/40">
                  {a.lastSignInAt ? `Dernière connexion le ${new Date(a.lastSignInAt).toLocaleDateString('fr-FR')}` : 'Ne s\'est jamais connecté'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={a.beekeeperId ?? ''}
                  disabled={busy === a.userId}
                  onChange={(e) => onLink(a, e.target.value)}
                  aria-label={`Apiculteur lié à ${a.email}`}
                  className="h-11 min-w-[11rem] flex-1 rounded-xl border border-forest-100 bg-cream-50 px-3 text-sm text-ink-900 outline-none focus:ring-2 focus:ring-honey-400"
                >
                  <option value="">Pas d'apiculteur lié</option>
                  {beekeepers.map((b) => (
                    <option key={b.id} value={b.id} disabled={taken.has(b.id)}>
                      {b.name}
                      {taken.has(b.id) ? ' (déjà lié)' : ''}
                    </option>
                  ))}
                </select>
                <button
                  disabled={busy === `admin-${a.userId}`}
                  onClick={() => run(`admin-${a.userId}`, () => setAdmin(a.userId, !a.isAdmin))}
                  className={`h-11 rounded-xl px-4 text-sm font-medium transition ${
                    a.isAdmin ? 'bg-forest-800 text-white hover:bg-forest-700' : 'border border-forest-100 bg-white text-ink-900/70 hover:bg-cream-50'
                  }`}
                  aria-pressed={a.isAdmin}
                >
                  {a.isAdmin ? 'Admin ✓' : 'Rendre admin'}
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
