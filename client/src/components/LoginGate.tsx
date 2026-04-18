import { useState, useEffect, type ReactNode } from 'react'

const SESSION_KEY = 'lt_secret'

interface LoginGateProps {
  children: ReactNode
}

export function LoginGate({ children }: LoginGateProps) {
  const [authenticated, setAuthenticated] = useState(false)
  const [checking, setChecking] = useState(true)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // On every mount (including page reload), verify the stored secret against the server.
  // If the server restarted with a new secret, or the secret is missing, show the login form.
  useEffect(() => {
    const stored = sessionStorage.getItem(SESSION_KEY)
    if (!stored) {
      setChecking(false)
      return
    }
    fetch('/api/stats', { headers: { Authorization: `Bearer ${stored}` } })
      .then((res) => {
        if (res.ok) {
          setAuthenticated(true)
        } else {
          sessionStorage.removeItem(SESSION_KEY)
        }
      })
      .catch(() => {
        sessionStorage.removeItem(SESSION_KEY)
      })
      .finally(() => setChecking(false))
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!input.trim()) return
    setLoading(true)
    setError('')

    try {
      const res = await fetch('/api/stats', {
        headers: { Authorization: `Bearer ${input.trim()}` },
      })
      if (res.ok) {
        sessionStorage.setItem(SESSION_KEY, input.trim())
        setAuthenticated(true)
      } else {
        setError('Secret non valido')
      }
    } catch {
      setError('Errore di connessione al server')
    } finally {
      setLoading(false)
    }
  }

  if (checking) return null
  if (authenticated) return <>{children}</>

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <form
        data-testid="login-form"
        onSubmit={handleSubmit}
        className="bg-gray-900 border border-gray-800 rounded-xl p-8 w-full max-w-sm space-y-4"
      >
        <h1 className="text-white text-xl font-semibold">LinkTracker</h1>
        <p className="text-gray-400 text-sm">Inserisci il DASHBOARD_SECRET per accedere.</p>
        <input
          data-testid="login-secret-input"
          type="password"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Dashboard secret..."
          className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          autoFocus
        />
        {error && <p data-testid="login-error" className="text-red-400 text-sm">{error}</p>}
        <button
          data-testid="login-submit-btn"
          type="submit"
          disabled={loading}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-medium transition"
        >
          {loading ? 'Verifica...' : 'Accedi'}
        </button>
      </form>
    </div>
  )
}
