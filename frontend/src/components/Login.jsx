import React, { useState } from 'react'
import { register, login, getGoogleUrl } from '../utils/api'
import BrandMark from './BrandMark'
import { useAuth } from '../context/AuthContext'

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
      <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
      <path fill="#FF3D00" d="m6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
      <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
      <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
    </svg>
  )
}

export default function Login({ tools }) {
  const { login: authLogin, sessionExpired } = useAuth()
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(sessionExpired ? 'Your session expired. Please sign in again.' : '')

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMsg('')
    setBusy(true)
    try {
      if (mode === 'register') {
        const res = await register(form)
        authLogin(res.data.token, res.data.user)
      } else {
        const res = await login({ email: form.email, password: form.password })
        authLogin(res.data.token, res.data.user)
      }
    } catch (err) {
      const detail = err.response?.data?.detail
      setError(Array.isArray(detail) ? 'Please fill all fields correctly.' : detail || 'Something went wrong.')
    }
    setBusy(false)
  }

  async function handleGoogle() {
    setError('')
    setMsg('')
    setBusy(true)
    try {
      const res = await getGoogleUrl()
      // Keep OAuth in this tab.  Popup flows are often blocked or detached by
      // browser privacy protections, which prevents the completed sign-in from
      // reaching the original dashboard tab.
      window.location.assign(res.data.url)
      return
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Google login is not set up yet. Create a free Google Cloud OAuth client and set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in backend/.env, then restart the backend. Instructions are in the README.'
      )
    }
    setBusy(false)
  }

  const isRegister = mode === 'register'

  function switchMode() {
    setMode(isRegister ? 'login' : 'register')
    setError('')
    setMsg('')
  }

  return (
    <div className="login-page">
      <aside className="login-aside">
        <div className="brand"><BrandMark /> MyLife</div>
        <div>
          <p className="login-pitch">Your spending, hours, tasks and schedule, on one record.</p>
          <div className="login-strip" aria-hidden="true">
            <span style={{ left: '4%', width: '30%' }}>Deep work</span>
            <span style={{ left: '40%', width: '18%' }}>Lunch</span>
            <span style={{ left: '66%', width: '24%' }}>Client call</span>
          </div>
        </div>
        <p className="login-note">Export to Excel or PDF, or sync with Google Workspace.</p>
      </aside>

      <main className="login-main">
        <div className="login-tools">{tools}</div>
        <div className="login-form">
          <h1>{isRegister ? 'Create your account' : 'Sign in'}</h1>
          <p className="login-switch">
            {isRegister ? 'Already have an account?' : 'New to MyLife?'}{' '}
            <button type="button" className="link-btn" onClick={switchMode}>
              {isRegister ? 'Sign in' : 'Create an account'}
            </button>
          </p>

          {msg && <div className="alert info" role="status">{msg}</div>}
          {error && <div className="alert error" role="alert">{error}</div>}

          <button type="button" className="btn btn-outline btn-block" onClick={handleGoogle} disabled={busy}>
            <GoogleIcon /> Continue with Google
          </button>
          <div className="login-divider"><span>or use email</span></div>

          <form onSubmit={handleSubmit}>
            {isRegister && (
              <div className="form-group">
                <label htmlFor="login-name">Name</label>
                <input
                  id="login-name"
                  type="text"
                  autoComplete="name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
            )}
            <div className="form-group">
              <label htmlFor="login-email">Email</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type="password"
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                aria-describedby={isRegister ? 'login-password-hint' : undefined}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
                minLength={6}
              />
              {isRegister && <small id="login-password-hint">Use at least 6 characters.</small>}
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Please wait' : isRegister ? 'Create account' : 'Sign in'}
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}
