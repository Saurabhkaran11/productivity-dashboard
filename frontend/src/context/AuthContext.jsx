import React, { createContext, useContext, useState, useCallback, useEffect } from 'react'
import { getMe } from '../utils/api'

const AuthContext = createContext(null)

// Links from the server carry their secret after #, which browsers never send
// over the network. Read it once, then take it out of the address bar.
const LINK = new URLSearchParams(window.location.hash.slice(1))
const RESET_TOKEN = LINK.get('reset') || ''
const GOOGLE_TOKEN = LINK.get('google_token')
if (RESET_TOKEN || GOOGLE_TOKEN) {
  window.history.replaceState({}, '', window.location.pathname)
}
if (RESET_TOKEN) {
  // A reset ends every session, so show the reset form even when signed in.
  localStorage.removeItem('pd_token')
  localStorage.removeItem('pd_user')
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('pd_token') || '')
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('pd_user') || 'null')
    } catch {
      return null
    }
  })
  const [loading, setLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)
  const [resetToken, setResetToken] = useState(RESET_TOKEN)

  const persist = useCallback((t, u) => {
    setToken(t)
    setUser(u)
    setSessionExpired(false)
    setResetToken('')
    localStorage.setItem('pd_token', t)
    localStorage.setItem('pd_user', JSON.stringify(u))
  }, [])

  const login = useCallback((t, u) => {
    persist(t, u)
  }, [persist])

  const logout = useCallback(() => {
    setToken('')
    setUser(null)
    localStorage.removeItem('pd_token')
    localStorage.removeItem('pd_user')
  }, [])

  useEffect(() => {
    const onExpired = () => {
      logout()
      setSessionExpired(true)
    }
    window.addEventListener('pd:session-expired', onExpired)
    return () => window.removeEventListener('pd:session-expired', onExpired)
  }, [logout])

  // Finish a Google sign-in, or a Google product connection.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const googleToken = GOOGLE_TOKEN
    const googleProductConnected = params.get('google_connected')
    const cleanUrl = () => window.history.replaceState({}, '', window.location.pathname)

    async function handleGoogleToken() {
      if (googleProductConnected) {
        cleanUrl()
        if (window.opener) {
          window.opener.focus()
          window.close()
        }
        setLoading(false)
        return
      }
      if (!googleToken) {
        setLoading(false)
        return
      }
      try {
        const res = await getMe(googleToken)
        persist(googleToken, res.data)
        // The parent tab receives the storage event above; the temporary
        // OAuth window can now close itself without interrupting the user.
        if (window.opener) {
          window.opener.focus()
          window.close()
        }
      } catch {
        // token invalid/expired
      }
      cleanUrl()
      setLoading(false)
    }

    handleGoogleToken()
  }, [persist])

  // A Google sign-in happens in a small separate window.  Its localStorage
  // update is delivered to this window as a `storage` event, allowing the
  // dashboard to become authenticated without asking the user to refresh.
  useEffect(() => {
    const syncAuth = (event) => {
      if (event.key !== 'pd_token' && event.key !== 'pd_user') return
      const nextToken = localStorage.getItem('pd_token') || ''
      let nextUser = null
      try {
        nextUser = JSON.parse(localStorage.getItem('pd_user') || 'null')
      } catch {
        nextUser = null
      }
      setToken(nextToken)
      setUser(nextUser)
      setLoading(false)
    }

    window.addEventListener('storage', syncAuth)
    return () => window.removeEventListener('storage', syncAuth)
  }, [])

  const value = { token, user, login, logout, loading, sessionExpired, resetToken }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
