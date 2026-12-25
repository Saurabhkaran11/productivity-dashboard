import React, { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { register, login, getGoogleUrl, verifyEmail, resendCode, forgotPassword, resetPassword } from '../utils/api'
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

const MIN_PASSWORD = 8

const TITLES = {
  login: 'Sign in',
  register: 'Start your free trial',
  verify: 'Check your email',
  forgot: 'Reset your password',
  sent: 'Check your email',
  reset: 'Choose a new password',
}
const SUBMIT = {
  login: 'Sign in',
  register: 'Start free trial',
  verify: 'Confirm email',
  forgot: 'Send reset link',
  reset: 'Save password',
}

/**
 * Sign in, create an account, confirm an email or reset a password.
 * `mode` is a key of TITLES, or null when the window is closed.
 */
export default function SignInDialog({ mode, setMode }) {
  const { login: authLogin, sessionExpired, resetToken } = useAuth()
  const ref = useRef(null)
  const titleRef = useRef(null)
  const shown = useRef(mode)
  const [form, setForm] = useState({ name: '', email: '', password: '', code: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(sessionExpired ? 'You were signed out. Please sign in again.' : '')

  useEffect(() => {
    const dialog = ref.current
    if (mode && !dialog.open) dialog.showModal()
    if (!mode && dialog.open) dialog.close()
    // Changing step replaces the button that was pressed, so move focus with it.
    if (mode && shown.current && shown.current !== mode) {
      (dialog.querySelector('form input') || titleRef.current).focus()
    }
    shown.current = mode
  }, [mode])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  function goTo(next) {
    setMode(next)
    setError('')
    setMsg('')
  }

  function showError(err) {
    const detail = err.response?.data?.detail
    setError(typeof detail === 'string' ? detail : err.response ? 'Fill in every field, then try again.' : 'MyLife could not be reached. Check your connection, then try again.')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMsg('')
    setBusy(true)
    try {
      const { name, email, password, code } = form
      if (mode === 'forgot') {
        await forgotPassword(email)
        goTo('sent')
      } else {
        const res = await (
          mode === 'register' ? register({ name, email, password })
            : mode === 'verify' ? verifyEmail({ email, code, password })
              : mode === 'reset' ? resetPassword({ token: resetToken, password })
                : login({ email, password })
        )
        if (res.data.verification_required) {
          setForm({ ...form, code: '' })
          goTo('verify')
        } else {
          authLogin(res.data.token, res.data.user)
          return
        }
      }
    } catch (err) {
      showError(err)
    }
    setBusy(false)
  }

  async function handleResend() {
    setError('')
    setMsg('')
    setBusy(true)
    try {
      await resendCode(form.email)
      setMsg('If a minute has passed since the last email, a new code is on its way.')
    } catch (err) {
      showError(err)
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
  const isStart = isRegister || mode === 'login'
  const newPassword = isRegister || mode === 'reset'

  return (
    <dialog className="auth" ref={ref} aria-labelledby="auth-title" onClose={() => setMode(null)}>
      <div className="auth-head">
        <h2 id="auth-title" ref={titleRef} tabIndex={mode === 'sent' ? -1 : undefined}>{TITLES[mode]}</h2>
        <button type="button" className="icon-btn" onClick={() => setMode(null)} aria-label="Close">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      {isStart && (
        <p className="login-switch">
          {isRegister ? 'Already have an account?' : 'New to MyLife?'}{' '}
          <button type="button" className="link-btn" onClick={() => goTo(isRegister ? 'login' : 'register')}>
            {isRegister ? 'Sign in' : 'Start free trial'}
          </button>
        </p>
      )}
      {mode === 'verify' && (
        <p className="login-switch">We sent an email to <strong>{form.email}</strong>. Enter the code from it.</p>
      )}
      {mode === 'forgot' && <p className="login-switch">Enter your account email and we will send you a link.</p>}
      {mode === 'sent' && (
        <p className="login-switch">
          If <strong>{form.email}</strong> has an account, we sent it a link to choose a new password. The link works for 1 hour.
        </p>
      )}
      {mode === 'reset' && <p className="login-switch">Saving it signs you out on every other device.</p>}

      {msg && <div className="alert info" role="status">{msg}</div>}
      {error && <div className="alert error" role="alert">{error}</div>}

      {isStart && (
        <>
          <button type="button" className="btn btn-outline btn-block" onClick={handleGoogle} disabled={busy}>
            <GoogleIcon /> Continue with Google
          </button>
          <div className="login-divider"><span>or use email</span></div>
        </>
      )}

      {SUBMIT[mode] && (
        <form onSubmit={handleSubmit}>
          {isRegister && (
            <div className="form-group">
              <label htmlFor="login-name">Name</label>
              <input id="login-name" type="text" autoComplete="name" value={form.name} onChange={set('name')} required />
            </div>
          )}
          {(isStart || mode === 'forgot') && (
            <div className="form-group">
              <label htmlFor="login-email">Email</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={set('email')}
                placeholder="you@example.com"
                required
              />
            </div>
          )}
          {mode === 'verify' && (
            <div className="form-group">
              <label htmlFor="login-code">Code</label>
              <input
                id="login-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\s*(\d\s*){8}"
                title="The 8 digits from the email"
                value={form.code}
                onChange={set('code')}
                required
              />
            </div>
          )}
          {(isStart || mode === 'reset') && (
            <div className="form-group">
              <label htmlFor="login-password">{mode === 'reset' ? 'New password' : 'Password'}</label>
              <input
                id="login-password"
                type="password"
                autoComplete={newPassword ? 'new-password' : 'current-password'}
                aria-describedby={newPassword ? 'login-password-hint' : undefined}
                value={form.password}
                onChange={set('password')}
                required
                minLength={newPassword ? MIN_PASSWORD : undefined}
              />
              {newPassword && <small id="login-password-hint">Use at least {MIN_PASSWORD} characters.</small>}
            </div>
          )}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Please wait' : SUBMIT[mode]}
          </button>
        </form>
      )}

      {mode !== 'register' && (
        <p className="auth-more">
          {mode === 'login' && <button type="button" className="link-btn" onClick={() => goTo('forgot')}>Forgot password?</button>}
          {mode === 'verify' && <button type="button" className="link-btn" onClick={handleResend} disabled={busy}>Send a new code</button>}
          {mode === 'reset' && <button type="button" className="link-btn" onClick={() => goTo('forgot')}>Ask for a new link</button>}
          {mode && mode !== 'login' && <button type="button" className="link-btn" onClick={() => goTo('login')}>Back to sign in</button>}
        </p>
      )}
    </dialog>
  )
}
