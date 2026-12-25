import React, { useState, useCallback, useMemo, Suspense, lazy, useEffect } from 'react'
import {
  LayoutDashboard, Wallet, ListTodo, Timer, CalendarDays,
  ChartColumn, FileDown, Settings, LogOut, Cloud, Menu, X,
} from 'lucide-react'
import { recordView } from './utils/api'
import { useAuth } from './context/AuthContext'
import useVoice, { supportsVoiceInput } from './hooks/useVoice'
import A11yBar from './components/A11yBar'
import BrandMark from './components/BrandMark'
import HelpOverlay from './components/HelpOverlay'
import ExportSection from './components/ExportSection'
import Landing from './components/Landing'
import QuickCapture from './components/QuickCapture'

// Pages load on first visit, which keeps the charts out of the sign-in bundle.
const Dashboard = lazy(() => import('./components/Dashboard'))
const SpendingTracker = lazy(() => import('./components/SpendingTracker'))
const TodoList = lazy(() => import('./components/TodoList'))
const WorkTracker = lazy(() => import('./components/WorkTracker'))
const Schedule = lazy(() => import('./components/Schedule'))
const SettingsPage = lazy(() => import('./components/SettingsPage'))
const GooglePage = lazy(() => import('./components/GooglePage'))

const TrafficPage = lazy(() => import('./components/TrafficPage'))

const NAV_GROUPS = [
  [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'spending', label: 'Spending', icon: Wallet },
    { id: 'todos', label: 'To-do list', icon: ListTodo },
    { id: 'work', label: 'Work tracker', icon: Timer },
    { id: 'schedule', label: 'Schedule', icon: CalendarDays },
  ],
  [
    { id: 'google', label: 'My Google', icon: Cloud },
    { id: 'export', label: 'Export', icon: FileDown },
    { id: 'settings', label: 'Settings', icon: Settings },
  ],
]
const ADMIN_NAV = [{ id: 'traffic', label: 'Browser traffic', icon: ChartColumn }]

// Counts one visit per time the app is opened, and one view per page shown.
let lastRecorded = null
function recordPage(page) {
  if (page === lastRecorded) return
  recordView(page, lastRecorded === null).catch(() => {})
  lastRecorded = page
}

const PAGE_VOICE_TEXT = {
  dashboard: 'You are on the Dashboard page. It shows your spending, work hours, and to-do progress at a glance.',
  spending: 'You are on the Spending page. Add an expense, pick a category and date, and see charts of where your money goes.',
  todos: 'You are on the To-Do List page. Add a task, set its priority, and check it off when it is done.',
  work: 'You are on the Work Tracker page. Log the hours you worked on each task or project.',
  schedule: 'You are on the Schedule page. Plan your day by adding events with a start and end time.',
  google: 'You are on the My Google page. See your Gmail inbox, Drive files, Sheets and Calendar all in one place.',
  export: 'You are on the Export page. Download your data as a PDF or Excel file.',
  traffic: 'You are on the Browser traffic page. It shows which browsers and devices people use to open MyLife.',
  settings: 'You are on the Settings page. Connect Google, set up email reports, and change how the app looks for you.',
}

export default function App() {
  const { user, loading, logout } = useAuth()
  const [page, setPage] = useState('dashboard')
  const [helpOpen, setHelpOpen] = useState(false)
  const [dataVersion, setDataVersion] = useState(0)
  const [navOpen, setNavOpen] = useState(false)

  useEffect(() => {
    if (!navOpen) return undefined
    const onKey = (event) => { if (event.key === 'Escape') setNavOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [navOpen])

  const navGroups = useMemo(() => (user?.is_admin ? [...NAV_GROUPS, ADMIN_NAV] : NAV_GROUPS), [user?.is_admin])

  useEffect(() => {
    if (!loading) recordPage(user ? page : 'login')
  }, [loading, user, page])

  const goToPage = useCallback((id) => {
    if (navGroups.flat().some((n) => n.id === id)) setPage(id)
  }, [navGroups])

  const announcePage = useCallback((id) => {
    return PAGE_VOICE_TEXT[id] || PAGE_VOICE_TEXT.dashboard
  }, [])

  const voice = useVoice({
    onCommand: (cmd) => {
      const match = [
        ...(user?.is_admin ? [['traffic', /traffic|browser/]] : []),
        ['dashboard', /dashboard|home/],
        ['spending', /spending|money|expense/],
        ['todos', /to[- ]do|todo|task/],
        ['work', /\bwork\b/],
        ['schedule', /schedule|calendar/],
        ['google', /\bgoogle\b|gmail|my google|drive/],
        ['export', /export|download|report/],
        ['settings', /setting/],
        ['help', /help/],
      ].find(([, re]) => re.test(cmd))
      if (!match) {
        voice.speak(`I heard "${cmd}". Try saying a page name like Dashboard, Spending, or To Do List.`)
        return
      }
      if (match[0] === 'help') {
        setHelpOpen(true)
        voice.speak('Opening help. You can also say any page name to go there.')
      } else {
        goToPage(match[0])
        setTimeout(() => voice.speak(announcePage(match[0])), 250)
      }
    },
  })

  const handleAnnounce = useCallback(() => {
    if (!user) {
      voice.speak('Welcome to MyLife. This page follows one ordinary day and shows how MyLife keeps your spending, hours, tasks and plans together. To try it without an account, choose Try the demo. To begin, choose Start free trial or Sign in.')
      return
    }
    voice.speak(announcePage(page))
  }, [user, page, voice, announcePage])

  const tools = (
    <A11yBar
      speak={voice.speak}
      listening={voice.listening}
      toggleListening={voice.toggleListening}
      voiceSupported={supportsVoiceInput()}
      onAnnounce={handleAnnounce}
      onOpenHelp={() => setHelpOpen(true)}
    />
  )
  const help = helpOpen && <HelpOverlay onClose={() => setHelpOpen(false)} speak={voice.speak} />

  if (loading) {
    return <div className="boot" role="status"><BrandMark size={36} /><span>Loading MyLife</span></div>
  }

  if (!user) {
    return (
      <>
        <Landing tools={tools} />
        {help}
      </>
    )
  }

  const renderPage = () => {
    switch (page) {
      case 'dashboard': return <Dashboard refreshKey={dataVersion} onNavigate={goToPage} />
      case 'spending': return <SpendingTracker refreshKey={dataVersion} />
      case 'todos': return <TodoList refreshKey={dataVersion} />
      case 'work': return <WorkTracker refreshKey={dataVersion} />
      case 'schedule': return <Schedule refreshKey={dataVersion} />
      case 'google': return <GooglePage />
      case 'export': return <ExportSection />
      case 'traffic': return <TrafficPage />
      case 'settings': return <SettingsPage onOpenGoogle={() => goToPage('google')} />
      default: return <Dashboard onNavigate={goToPage} />
    }
  }

  return (
    <>
      <div className="app">
        <a className="skip-link" href="#main">Skip to content</a>
        {navOpen && <div className="nav-scrim" onClick={() => setNavOpen(false)} />}
        <nav className={`sidebar ${navOpen ? 'is-open' : ''}`} id="main-nav" aria-label="Main">
          <div className="brand"><BrandMark /> MyLife</div>
          {navGroups.map((group, i) => (
            <ul key={i}>
              {group.map(({ id, label, icon: Icon }) => (
                <li key={id}>
                  <button
                    type="button"
                    className={`nav-item ${page === id ? 'active' : ''}`}
                    onClick={() => { goToPage(id); setHelpOpen(false); setNavOpen(false) }}
                    aria-current={page === id ? 'page' : undefined}
                  >
                    <Icon size={18} aria-hidden="true" />
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          ))}
          <div className="sidebar-user">
            <span className="avatar" aria-hidden="true">{user.name?.slice(0, 1).toUpperCase()}</span>
            <span className="sidebar-user-text">
              <strong>{user.name}</strong>
              <span>{user.email}</span>
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Log out"
              title="Log out"
              onClick={() => {
                voice.speak(`Goodbye ${user.name}. You are now logged out.`)
                setTimeout(logout, 300)
              }}
            >
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        </nav>
        <div className="workspace">
          <div className="topbar">
            <button
              type="button"
              className="icon-btn nav-toggle"
              onClick={() => setNavOpen((o) => !o)}
              aria-expanded={navOpen}
              aria-controls="main-nav"
              aria-label={navOpen ? 'Close menu' : 'Open menu'}
            >
              {navOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            </button>
            <QuickCapture page={page} onCreated={() => setDataVersion((version) => version + 1)} />
            {tools}
          </div>
          <main className="main" id="main" tabIndex={-1}>
            <Suspense fallback={<p className="empty" role="status">Loading</p>}>
              {renderPage()}
            </Suspense>
          </main>
        </div>
      </div>
      {help}
    </>
  )
}
