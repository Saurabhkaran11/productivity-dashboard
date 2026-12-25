import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { SettingsProvider } from './context/SettingsContext'
import { ConfirmProvider } from './components/ConfirmDialog'
import '@fontsource-variable/hanken-grotesk'
import './App.css'

// After a deploy, an open tab may ask for a page file that no longer exists.
// Reload once to pick up the new build.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('pd_reloaded_at') || 0)
  if (Date.now() - last < 60000) return
  event.preventDefault()
  sessionStorage.setItem('pd_reloaded_at', String(Date.now()))
  window.location.reload()
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <SettingsProvider>
      <AuthProvider>
        <ConfirmProvider>
          <App />
        </ConfirmProvider>
      </AuthProvider>
    </SettingsProvider>
  </React.StrictMode>,
)
