import React, { useState, useEffect } from 'react'
import {
  LogOut, Cloud, Table2, HardDrive, Mail, Send,
  CheckCircle2, RefreshCw, Loader2, ClipboardCheck,
  ShieldCheck, SlidersHorizontal,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useUISettings, THEMES } from '../context/SettingsContext'
import {
  getGoogleProducts, getSyncStatus, syncSheets, syncDrive,
  sendReportEmail, sendTestEmail, getEmailSettings, saveEmailSettings,
  syncLocalTodosToGoogle, getAutomationSettings, saveAutomationSettings, runWeeklyAutomation,
} from '../utils/api'
import { PageHeader } from './ui'
import { getGoogleProductIcon, GOOGLE_PRODUCT_ACCENTS } from '../constants/googleProducts'

const browserTimeZone = typeof Intl === 'undefined'
  ? 'UTC'
  : Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

export default function SettingsPage({ onOpenGoogle }) {
  const { user, logout } = useAuth()
  const { settings, update } = useUISettings()
  const [syncStatus, setSyncStatus] = useState(null)
  const [googleProducts, setGoogleProducts] = useState([])
  const [googleRefreshing, setGoogleRefreshing] = useState(false)
  const [googleCheckedAt, setGoogleCheckedAt] = useState(null)
  const [googleStatusError, setGoogleStatusError] = useState('')
  const [googleCatalogError, setGoogleCatalogError] = useState('')
  const [busy, setBusy] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const [sheetsPeriod, setSheetsPeriod] = useState('monthly')
  const [drivePeriod, setDrivePeriod] = useState('monthly')
  const [reportPeriod, setReportPeriod] = useState('daily')

  const [emailCfg, setEmailCfg] = useState({
    smtp_host: '', smtp_port: 587, smtp_user: '', smtp_password: '',
    daily_report: 0, report_time: '18:00',
  })
  const [automationCfg, setAutomationCfg] = useState({
    weekly_report: 0,
    weekly_report_day: 0,
    weekly_report_time: '09:00',
    weekly_timezone: browserTimeZone,
    auto_sync_sheets: 0,
    auto_sync_drive: 0,
    auto_sync_tasks: 0,
    todo_google_sync: 1,
  })

  useEffect(() => {
    loadStatus()
    loadEmailSettings()
    loadAutomationSettings()
  }, [])

  async function loadStatus({ announce = false } = {}) {
    setGoogleRefreshing(true)
    setGoogleStatusError('')
    setGoogleCatalogError('')
    try {
      const statusResponse = await getSyncStatus()
      setSyncStatus(statusResponse.data)
      setGoogleCheckedAt(new Date())

      try {
        const productsResponse = await getGoogleProducts()
        setGoogleProducts(productsResponse.data.products || [])
      } catch (catalogError) {
        setGoogleProducts([])
        setGoogleCatalogError(catalogError.response?.data?.detail || 'Could not load the Google tool catalog.')
      }

      if (announce) flash('Google login and tool status updated.')
    } catch (e) {
      setGoogleStatusError(e.response?.data?.detail || 'Could not check your Google connection. Sign out and back in, then try again.')
      if (announce) {
        setError(e.response?.data?.detail || 'Could not refresh Google status.')
        setResult(null)
      }
    } finally {
      setGoogleRefreshing(false)
    }
  }

  async function loadEmailSettings() {
    try {
      const res = await getEmailSettings()
      setEmailCfg((c) => ({ ...c, ...res.data }))
    } catch (e) { /* ignore */ }
  }

  async function loadAutomationSettings() {
    try {
      const res = await getAutomationSettings()
      const hasSavedAutomation = Boolean(
        res.data.weekly_report || res.data.auto_sync_sheets || res.data.auto_sync_drive ||
        res.data.auto_sync_tasks || res.data.weekly_automation_last_run ||
        (res.data.weekly_timezone && res.data.weekly_timezone !== 'UTC')
      )
      setAutomationCfg((c) => ({
        ...c,
        ...res.data,
        weekly_timezone: hasSavedAutomation ? (res.data.weekly_timezone || browserTimeZone) : browserTimeZone,
      }))
    } catch (e) { /* Settings remain usable with safe opt-in defaults. */ }
  }

  function flash(message) {
    setResult(message)
    setError('')
    setTimeout(() => setResult(null), 6000)
  }

  async function handleSync(kind) {
    setBusy(kind)
    setError('')
    setResult(null)
    try {
      if (kind === 'sheets') {
        const res = await syncSheets('all', sheetsPeriod)
        flash(`Synced to Google Sheets: ${res.data.spreadsheet_title}`)
      } else {
        const res = await syncDrive(drivePeriod)
        flash(`Backed up to Google Drive (Excel + PDF).`)
      }
    } catch (e) {
      setError(e.response?.data?.detail || 'Sync failed. Make sure Google is connected.')
    }
    setBusy('')
    loadStatus()
  }

  async function handleSendReport() {
    setBusy('report')
    setError('')
    setResult(null)
    try {
      const res = await sendReportEmail(reportPeriod)
      flash(`Report sent to ${res.data.sent_to}`)
    } catch (e) {
      setError(e.response?.data?.detail || 'Could not send email.')
    }
    setBusy('')
  }

  async function handleTestEmail() {
    setBusy('test')
    setError('')
    setResult(null)
    try {
      const res = await sendTestEmail()
      flash(`Test email sent to ${res.data.sent_to}`)
    } catch (e) {
      setError(e.response?.data?.detail || 'Could not send email.')
    }
    setBusy('')
  }

  async function handleSaveEmail() {
    setBusy('save')
    setError('')
    try {
      await saveEmailSettings({
        smtp_host: emailCfg.smtp_host,
        smtp_port: Number(emailCfg.smtp_port) || 587,
        smtp_user: emailCfg.smtp_user,
        smtp_password: emailCfg.smtp_password,
        daily_report: emailCfg.daily_report ? 1 : 0,
        report_time: emailCfg.report_time,
      })
      if (emailCfg.smtp_password) setEmailCfg((c) => ({ ...c, smtp_password: '', smtp_password_saved: true }))
      flash('Email settings saved.')
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to save settings.')
    }
    setBusy('')
  }

  async function handleSaveAutomation() {
    setBusy('automation-save')
    setError('')
    try {
      const res = await saveAutomationSettings({
        ...automationCfg,
        weekly_report: automationCfg.weekly_report ? 1 : 0,
        weekly_report_day: Number(automationCfg.weekly_report_day),
        weekly_timezone: automationCfg.weekly_timezone || browserTimeZone,
        auto_sync_sheets: automationCfg.auto_sync_sheets ? 1 : 0,
        auto_sync_drive: automationCfg.auto_sync_drive ? 1 : 0,
        auto_sync_tasks: automationCfg.auto_sync_tasks ? 1 : 0,
        todo_google_sync: automationCfg.todo_google_sync ? 1 : 0,
      })
      setAutomationCfg((c) => ({ ...c, ...res.data }))
      flash('Weekly Google automation saved.')
    } catch (e) {
      setError(e.response?.data?.detail || 'Could not save weekly automation settings.')
    }
    setBusy('')
  }

  async function handleSyncTodos() {
    setBusy('tasks-sync')
    setError('')
    try {
      const res = await syncLocalTodosToGoogle()
      flash(`Google Tasks updated: ${res.data.created} added, ${res.data.updated} refreshed.`)
    } catch (e) {
      setError(e.response?.data?.detail || 'Could not sync local to-dos to Google Tasks.')
    }
    setBusy('')
  }

  async function handleRunWeeklyAutomation() {
    setBusy('automation-run')
    setError('')
    try {
      const res = await runWeeklyAutomation()
      const completed = Object.values(res.data.results || {}).filter((item) => item.status === 'ok').length
      flash(completed ? `Weekly automation completed ${completed} action${completed === 1 ? '' : 's'}.` : 'Weekly automation finished. Review the connected Google tools and delivery settings.')
    } catch (e) {
      setError(e.response?.data?.detail || 'Could not run the weekly automation.')
    }
    setBusy('')
  }

  const googleAccountLinked = syncStatus?.google_account_linked
  const serverConfigured = syncStatus?.google_configured_server
  const googleStatusKnown = Boolean(syncStatus)
  const enabledGoogleProducts = syncStatus?.products || []
  const gmailEnabled = enabledGoogleProducts.includes('gmail')
  const sheetsEnabled = enabledGoogleProducts.includes('sheets')
  const driveEnabled = enabledGoogleProducts.includes('drive')
  const tasksEnabled = enabledGoogleProducts.includes('tasks')

  return (
    <>
      <PageHeader title="Settings" />

      {result && <div className="alert success" role="status"><CheckCircle2 size={18} /> {result}</div>}
      {error && <div className="alert error" role="alert">{error}</div>}

      {/* Google section */}
      <div className="form-card">
        <div className="settings-section-heading">
          <div>
            <h3>Google Workspace</h3>
            <p>Check your sign-in and choose which Google tools MyLife can use.</p>
          </div>
          <button className="btn btn-outline" onClick={() => loadStatus({ announce: true })} disabled={googleRefreshing}>
            {googleRefreshing ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />}
            Refresh status
          </button>
        </div>

        <div className="google-settings-status-grid">
          <div className={`google-settings-status ${serverConfigured ? 'is-ready' : ''}`}>
            <ShieldCheck size={18} />
            <div><span>Server configuration</span><strong>{!googleStatusKnown ? 'Checking…' : serverConfigured ? 'Ready' : 'Needs attention'}</strong></div>
          </div>
          <div className={`google-settings-status ${googleAccountLinked ? 'is-ready' : ''}`}>
            <Cloud size={18} />
            <div><span>Google login</span><strong>{googleAccountLinked ? 'Signed in' : 'Not linked'}</strong></div>
          </div>
          <div className={`google-settings-status ${enabledGoogleProducts.length ? 'is-ready' : ''}`}>
            <SlidersHorizontal size={18} />
            <div><span>Dashboard tools</span><strong>{enabledGoogleProducts.length} of {googleProducts.length || 5} added</strong></div>
          </div>
        </div>
        {googleCheckedAt && <p className="google-settings-last-checked">Last checked {googleCheckedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>}
        {googleStatusError && <div className="alert error">{googleStatusError}</div>}

        {googleStatusKnown && !serverConfigured && (
          <div className="notice">
            <strong>Google integration not configured on the server.</strong>
            <p style={{ marginTop: 6, lineHeight: 1.6 }}>
              To enable Google login, Sheets export, Drive backup and Gmail reports, follow the one-time setup
              in Google Cloud Console, then add{' '}
              <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> to{' '}
              your Render environment variables and redeploy.
            </p>
          </div>
        )}

        {serverConfigured && (
          <>
            {googleAccountLinked ? (
              <p className="status-ok">
                <CheckCircle2 size={18} /> Google login linked to {syncStatus?.google_email}
              </p>
            ) : (
              <p className="hint">
                Sign in with Google, then choose only the tools you want to use in your dashboard.
              </p>
            )}

            <section className="google-settings-catalog" aria-label="Available Google tools">
              <div className="google-settings-catalog-heading">
                <div>
                                    <h4>Google tools</h4>
                </div>
                <button className="btn btn-primary" onClick={onOpenGoogle}>
                  <SlidersHorizontal size={16} /> Manage Google tools
                </button>
              </div>
              <div className="google-settings-tool-list">
                {googleProducts.map((product) => {
                  const Icon = getGoogleProductIcon(product)
                  const isAdded = product.enabled
                  const accent = GOOGLE_PRODUCT_ACCENTS[product.icon || product.id]
                  return (
                    <div className={`google-settings-tool ${isAdded ? 'is-added' : ''}`} key={product.id}>
                      <span className="google-settings-tool-icon" style={{ '--product-accent': accent }}><Icon size={18} /></span>
                      <div>
                        <strong>{product.label}</strong>
                        <span>{product.api_name}</span>
                      </div>
                      <span className={`google-product-state ${isAdded ? 'is-added' : ''}`}>{isAdded ? 'Added' : 'Available'}</span>
                    </div>
                  )
                })}
              </div>
              {googleCatalogError && <p className="google-settings-last-checked">{googleCatalogError} Use Manage Google tools to try again.</p>}
            </section>

            {enabledGoogleProducts.some((product) => product === 'sheets' || product === 'drive') && (
              <div className="settings-block">
                {enabledGoogleProducts.includes('sheets') && (
                  <>
                    <h4>Sync to Google Sheets</h4>
                    <div className="form-row">
                      <div className="form-group" style={{ maxWidth: 200 }}>
                        <label>Period</label>
                        <select value={sheetsPeriod} onChange={(e) => setSheetsPeriod(e.target.value)}>
                          <option value="daily">Daily</option>
                          <option value="weekly">Weekly</option>
                          <option value="monthly">Monthly</option>
                          <option value="yearly">Yearly</option>
                        </select>
                      </div>
                      <button className="btn btn-primary" onClick={() => handleSync('sheets')} disabled={busy === 'sheets'}>
                        {busy === 'sheets' ? <Loader2 size={16} className="spin" /> : <Table2 size={16} />}
                        Export to Sheets
                      </button>
                    </div>
                  </>
                )}
                {enabledGoogleProducts.includes('drive') && (
                  <>
                    <h4 style={{ marginTop: 20 }}>Backup to Google Drive</h4>
                    <div className="form-row">
                      <div className="form-group" style={{ maxWidth: 200 }}>
                        <label>Period</label>
                        <select value={drivePeriod} onChange={(e) => setDrivePeriod(e.target.value)}>
                          <option value="daily">Daily</option>
                          <option value="weekly">Weekly</option>
                          <option value="monthly">Monthly</option>
                          <option value="yearly">Yearly</option>
                        </select>
                      </div>
                      <button className="btn btn-primary" onClick={() => handleSync('drive')} disabled={busy === 'drive'}>
                        {busy === 'drive' ? <Loader2 size={16} className="spin" /> : <HardDrive size={16} />}
                        Backup to Drive
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="settings-block automation-settings">
              <div className="automation-heading">
                <div>
                                    <h4>Weekly automation</h4>
                  <p>Choose what MyLife should save and deliver each week. Nothing runs until you save an option below.</p>
                </div>
                <button className="btn btn-outline" onClick={handleRunWeeklyAutomation} disabled={busy === 'automation-run'}>
                  {busy === 'automation-run' ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />}
                  Run weekly automation now
                </button>
              </div>

              <div className="form-row automation-schedule-row">
                <div className="form-group" style={{ maxWidth: 200 }}>
                  <label>Every</label>
                  <select value={automationCfg.weekly_report_day} onChange={(e) => setAutomationCfg({ ...automationCfg, weekly_report_day: Number(e.target.value) })}>
                    <option value={0}>Monday</option>
                    <option value={1}>Tuesday</option>
                    <option value={2}>Wednesday</option>
                    <option value={3}>Thursday</option>
                    <option value={4}>Friday</option>
                    <option value={5}>Saturday</option>
                    <option value={6}>Sunday</option>
                  </select>
                </div>
                <div className="form-group" style={{ maxWidth: 200 }}>
                  <label>At</label>
                  <input type="time" value={automationCfg.weekly_report_time} onChange={(e) => setAutomationCfg({ ...automationCfg, weekly_report_time: e.target.value })} />
                </div>
                <div className="form-group" style={{ minWidth: 240 }}>
                  <label>Timezone</label>
                  <input list="timezone-options" value={automationCfg.weekly_timezone} onChange={(e) => setAutomationCfg({ ...automationCfg, weekly_timezone: e.target.value })} placeholder={browserTimeZone} />
                  <datalist id="timezone-options">
                    <option value={browserTimeZone} />
                    <option value="UTC" />
                    <option value="America/Los_Angeles" />
                    <option value="America/New_York" />
                    <option value="Europe/London" />
                    <option value="Europe/Berlin" />
                    <option value="Asia/Kolkata" />
                    <option value="Asia/Singapore" />
                    <option value="Asia/Tokyo" />
                    <option value="Australia/Sydney" />
                  </datalist>
                </div>
              </div>

              <div className="automation-option-grid">
                <label className={`automation-option ${automationCfg.auto_sync_sheets ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={Boolean(automationCfg.auto_sync_sheets)} onChange={(e) => setAutomationCfg({ ...automationCfg, auto_sync_sheets: e.target.checked ? 1 : 0 })} />
                  <Table2 size={18} />
                  <span><strong>Save all data to Sheets</strong><small>{sheetsEnabled ? 'Creates a weekly spreadsheet with spending, tasks, work, and schedule.' : 'Add Google Sheets in My Google to activate this.'}</small></span>
                </label>
                <label className={`automation-option ${automationCfg.auto_sync_drive ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={Boolean(automationCfg.auto_sync_drive)} onChange={(e) => setAutomationCfg({ ...automationCfg, auto_sync_drive: e.target.checked ? 1 : 0 })} />
                  <HardDrive size={18} />
                  <span><strong>Archive Excel + PDF in Drive</strong><small>{driveEnabled ? 'Saves a weekly backup inside MyLife Productivity Backups.' : 'Add Google Drive in My Google to activate this.'}</small></span>
                </label>
                <label className={`automation-option ${automationCfg.auto_sync_tasks ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={Boolean(automationCfg.auto_sync_tasks)} onChange={(e) => setAutomationCfg({ ...automationCfg, auto_sync_tasks: e.target.checked ? 1 : 0 })} />
                  <ClipboardCheck size={18} />
                  <span><strong>Catch up all local to-dos</strong><small>{tasksEnabled ? 'Refreshes all existing MyLife to-dos in Google Tasks each week.' : 'Add Google Tasks in My Google to activate this.'}</small></span>
                </label>
                <label className={`automation-option ${automationCfg.weekly_report ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={Boolean(automationCfg.weekly_report)} onChange={(e) => setAutomationCfg({ ...automationCfg, weekly_report: e.target.checked ? 1 : 0 })} />
                  <Mail size={18} />
                  <span><strong>Email my weekly analysis</strong><small>{gmailEnabled ? 'Sends the report through your connected Gmail account.' : 'Uses SMTP if configured, or add Gmail in My Google.'}</small></span>
                </label>
              </div>

              <div className="automation-todo-row">
                <label className="automation-inline-option">
                  <input type="checkbox" checked={Boolean(automationCfg.todo_google_sync)} onChange={(e) => setAutomationCfg({ ...automationCfg, todo_google_sync: e.target.checked ? 1 : 0 })} />
                  <span><strong>Mirror new to-dos immediately</strong><small>{tasksEnabled ? 'New, completed, edited, and deleted MyLife tasks are kept aligned with Google Tasks.' : 'Connect Google Tasks first; your preference will be remembered.'}</small></span>
                </label>
                <button className="btn btn-outline" onClick={handleSyncTodos} disabled={!tasksEnabled || busy === 'tasks-sync'}>
                  {busy === 'tasks-sync' ? <Loader2 size={16} className="spin" /> : <ClipboardCheck size={16} />}
                  Sync existing to-dos now
                </button>
              </div>

              <div className="automation-footer">
                <p>For reliable live delivery, connect this schedule to the protected Render Cron endpoint after deployment. The app will also check while the web service is running.</p>
                <button className="btn btn-primary" onClick={handleSaveAutomation} disabled={busy === 'automation-save'}>
                  {busy === 'automation-save' ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />}
                  Save weekly automation
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Email section */}
      <div className="form-card">
        <h3>Email reports</h3>

        <h4>Send a report now</h4>
        <div className="form-row">
          <div className="form-group" style={{ maxWidth: 200 }}>
            <label>Period</label>
            <select value={reportPeriod} onChange={(e) => setReportPeriod(e.target.value)}>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
          <button className="btn btn-primary" onClick={handleSendReport} disabled={busy === 'report'}>
            {busy === 'report' ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
            Send report to my email
          </button>
          <button className="btn btn-outline" onClick={handleTestEmail} disabled={busy === 'test'}>
            {busy === 'test' ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />}
            Send test email
          </button>
        </div>
        {gmailEnabled ? (
          <p className="hint">
            Emails are sent through your connected Gmail account. You can also configure any SMTP server below.
          </p>
        ) : (
          <p className="hint">
            Add Gmail in My Google to send through Google, or configure SMTP below (for example, a Gmail App Password).
          </p>
        )}

        <h4 style={{ marginTop: 20 }}>SMTP server (optional)</h4>
        <div className="form-row">
          <div className="form-group">
            <label>SMTP host</label>
            <input value={emailCfg.smtp_host} onChange={(e) => setEmailCfg({ ...emailCfg, smtp_host: e.target.value })} placeholder="smtp.gmail.com" />
          </div>
          <div className="form-group" style={{ maxWidth: 110 }}>
            <label>Port</label>
            <input type="number" value={emailCfg.smtp_port} onChange={(e) => setEmailCfg({ ...emailCfg, smtp_port: e.target.value })} />
          </div>
          <div className="form-group">
            <label>User</label>
            <input autoComplete="off" value={emailCfg.smtp_user} onChange={(e) => setEmailCfg({ ...emailCfg, smtp_user: e.target.value })} placeholder="you@gmail.com" />
          </div>
          <div className="form-group">
            <label htmlFor="smtp-password">App password</label>
            <input id="smtp-password" type="password" autoComplete="new-password" value={emailCfg.smtp_password} onChange={(e) => setEmailCfg({ ...emailCfg, smtp_password: e.target.value })} placeholder={emailCfg.smtp_password_saved ? 'Saved' : ''} aria-describedby="smtp-password-hint" />
          </div>
        </div>
        <p className="hint" id="smtp-password-hint">
          {emailCfg.smtp_password_saved
            ? 'Leave the app password blank to keep it. If you change the host, port or user, enter it again.'
            : 'The app password is saved encrypted and never shown again.'}
        </p>

        <div className="form-row">
          <div className="form-group" style={{ maxWidth: 200 }}>
            <label>Daily report time</label>
            <input type="time" value={emailCfg.report_time} onChange={(e) => setEmailCfg({ ...emailCfg, report_time: e.target.value })} />
          </div>
          <div className="form-group" style={{ maxWidth: 200 }}>
            <label>Send daily report</label>
            <select value={emailCfg.daily_report ? 1 : 0} onChange={(e) => setEmailCfg({ ...emailCfg, daily_report: e.target.value === '1' })}>
              <option value="1">Yes</option>
              <option value="0">No</option>
            </select>
          </div>
          <button className="btn btn-primary" onClick={handleSaveEmail} disabled={busy === 'save'}>
            {busy === 'save' ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />}
            Save email settings
          </button>
        </div>
      </div>

      <div className="form-card">
        <h3>Appearance and accessibility</h3>
        <p className="hint">The accessibility options are also in the menu at the top of every page.</p>

        <div className="pref">
          <div><strong>Theme</strong></div>
          <div className="theme-picker" role="group" aria-label="Theme">
            {Object.keys(THEMES).map((key) => (
              <button
                type="button"
                key={key}
                className="theme-swatch"
                aria-pressed={settings.theme === key}
                onClick={() => update({ theme: key })}
              >
                <span className="theme-preview" data-swatch={key} aria-hidden="true"><i /><b /></span>
                {THEMES[key]}
              </button>
            ))}
          </div>
        </div>

        <div className="pref">
          <div>
            <strong>Text size</strong>
            <span>Applies to all text in the app</span>
          </div>
          <div className="ui-pref-controls">
            <button type="button" className="btn btn-outline btn-small" aria-label="Make text smaller" onClick={() => update({ fontSize: Math.max(0.85, Math.round((settings.fontSize - 0.15) * 100) / 100) })}>A−</button>
            <span className="ui-pref-value">{Math.round(settings.fontSize * 100)}%</span>
            <button type="button" className="btn btn-outline btn-small" aria-label="Make text bigger" onClick={() => update({ fontSize: Math.min(1.45, Math.round((settings.fontSize + 0.15) * 100) / 100) })}>A+</button>
          </div>
        </div>

        {[
          ['highContrast', 'High contrast', 'Black and white with strong outlines'],
          ['dyslexiaFont', 'Dyslexia-friendly font', 'Uses the OpenDyslexic typeface'],
          ['bigButtons', 'Larger buttons', 'Bigger targets that are easier to press'],
          ['reduceMotion', 'Reduce movement', 'Turns off transitions'],
        ].map(([key, label, description]) => (
          <button
            type="button"
            key={key}
            className="pref"
            role="switch"
            aria-checked={!!settings[key]}
            onClick={() => update({ [key]: !settings[key] })}
          >
            <span><strong>{label}</strong><span>{description}</span></span>
            <span className="switch" aria-hidden="true" />
          </button>
        ))}
      </div>

      <div className="form-card">
        <h3>Account</h3>
        <div className="pref">
          <div>
            <strong>{user?.name}</strong>
            <span>{user?.email}</span>
            {user?.google_email && user?.google_email !== user?.email && <span>Google account: {user.google_email}</span>}
          </div>
          <button type="button" className="btn btn-outline" onClick={logout}>
            <LogOut size={16} aria-hidden="true" /> Log out
          </button>
        </div>
      </div>
    </>
  )
}
