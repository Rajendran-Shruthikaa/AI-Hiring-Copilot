import { useState } from 'react'
import type { FormEvent } from 'react'
import { ShieldCheck, LogOut } from 'lucide-react'
import api from './api'
import HRDashboard from './components/HRDashboard'
import CandidateDashboard from './components/CandidateDashboard'
import './App.css'

interface User {
  id: string
  full_name: string
  role: 'hr' | 'candidate'
}

function App() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [user, setUser] = useState<User | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const response = await api.post('/auth/login', {
        email,
        password,
      })

      sessionStorage.setItem(
        'access_token',
        response.data.access_token
      )

      setUser(response.data.user)
      setPassword('')
    } catch {
      setError(
        'Login failed. Check your credentials or backend connection.'
      )
    } finally {
      setLoading(false)
    }
  }

  function handleLogout() {
    sessionStorage.removeItem('access_token')
    setUser(null)
    setEmail('')
    setPassword('')
    setError('')
  }

  if (user) {
    return (
      <div className="dashboard">

        <header className="dashboard-header">

          <div className="brand">
            <ShieldCheck size={30} />
            AI Hiring Copilot
          </div>

          <button onClick={handleLogout}>
            <LogOut size={18} /> Logout
          </button>

        </header>

        <main className="dashboard-content">

          <span className="role-label">
            {user.role === 'hr'
              ? 'HR PORTAL'
              : 'CANDIDATE PORTAL'}
          </span>

          <h1>Welcome, {user.full_name}</h1>

          <p>
            {user.role === 'hr'
              ? 'Manage positions, review applications and make informed hiring decisions.'
              : 'Explore available positions, submit applications and upload your CV.'}
          </p>

          {user.role === 'hr' ? (
            <HRDashboard />
          ) : (
            <CandidateDashboard />
          )}

        </main>

      </div>
    )
  }

  return (
    <div className="login-page">

      <section className="intro-panel">

        <ShieldCheck size={55} />

        <h1>
          AI Hiring<br />Copilot
        </h1>

        <p>
          Evidence-based recruitment.
          Human-led decisions.
        </p>

        <div className="feature">
          ✓ Blind candidate screening
        </div>

        <div className="feature">
          ✓ Intelligent CV processing
        </div>

        <div className="feature">
          ✓ Secure and transparent recruitment
        </div>

        <small>
          Designed to support, not replace, human judgement.
        </small>

      </section>

      <section className="login-panel">

        <form className="login-card" onSubmit={handleLogin}>

          <span className="role-label">
            SECURE ACCESS
          </span>

          <h2>Welcome back</h2>

          <p>Sign in to your account to continue.</p>

          {error && (
            <div className="error">{error}</div>
          )}

          <label htmlFor="email">
            Email address
          </label>

          <input
            id="email"
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />

          <label htmlFor="password">
            Password
          </label>

          <input
            id="password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />

          <button type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign in'}
          </button>

          <small>HR and candidate access portal</small>

        </form>

      </section>

    </div>
  )
}

export default App