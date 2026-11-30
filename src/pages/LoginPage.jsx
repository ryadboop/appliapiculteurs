import { useState } from 'react'
import { motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import logoWhite from '../assets/izigreen-logo-white.png'
import logoGreen from '../assets/izigreen-logo-green.png'
import { HoneycombPattern } from '../components/Hero'

export default function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    const { error } = await signIn(email, password)
    if (error) {
      setError(
        error.message === 'Invalid login credentials'
          ? 'Email ou mot de passe incorrect.'
          : error.message
      )
    }
    setSubmitting(false)
  }

  return (
    <div className="hero-bg relative flex min-h-screen flex-col overflow-hidden md:flex-row">
      <HoneycombPattern />
      <div className="relative flex flex-1 flex-col items-center justify-center gap-4 px-6 pb-10 pt-16 text-center text-white md:pb-16">
        <img src={logoWhite} alt="izigreen" className="h-12 w-auto md:h-14" />
        <p className="text-xl font-medium leading-snug text-white/95 md:text-2xl" style={{ fontFamily: 'var(--font-display)' }}>
          Le suivi de vos ruches,<br />simplement.
        </p>
      </div>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="relative w-full rounded-t-[30px] bg-white px-6 pb-8 pt-7 shadow-2xl md:flex md:w-[26rem] md:flex-col md:justify-center md:rounded-none md:px-10"
      >
        <img src={logoGreen} alt="" className="mb-5 hidden h-6 w-auto self-start md:block" />
        <h1 className="mb-1 text-2xl font-semibold text-ink-900" style={{ fontFamily: 'var(--font-display)' }}>Connexion</h1>
        <p className="mb-6 text-sm text-ink-900/70">Accès réservé aux équipes et aux apiculteurs partenaires.</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-bold text-ink-900 mb-1.5">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#dce8e2] bg-cream-50 px-4 h-[52px] text-ink-900 outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition"
              placeholder="prenom.nom@izigreen.fr"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-bold text-ink-900 mb-1.5">
              Mot de passe
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[#dce8e2] bg-cream-50 px-4 h-[52px] text-ink-900 outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2"
            >
              {error}
            </motion.p>
          )}

          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-forest-800 text-white font-bold h-[54px] mt-2 hover:bg-forest-700 transition disabled:opacity-60"
          >
            {submitting ? 'Connexion…' : 'Se connecter'}
          </motion.button>
        </form>

        <p className="text-xs text-ink-900/60 mt-6 text-center">
          Pas encore de compte ? Demande à un administrateur de t'en créer un.
        </p>
      </motion.div>
    </div>
  )
}
