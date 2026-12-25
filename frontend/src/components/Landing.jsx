import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import {
  classifyQuickCapture, parseQuickSchedule, parseQuickSpending, parseQuickTodo, parseQuickWork, todayIso,
} from '../utils/quickCapture'
import { useAuth } from '../context/AuthContext'
import { useUISettings } from '../context/SettingsContext'
import { hours, money, tableDay, toMinutes } from '../utils/format'
import BrandMark from './BrandMark'
import SignInDialog from './SignInDialog'
import { DayStrip, RankedBars, Stats } from './ui'

// One made-up day. Every figure on this page comes from these rows, so the story always adds up.
const DAY = [
  { title: 'Breakfast', start: '07:40', end: '08:40' },
  { title: 'Deep work', start: '09:00', end: '11:30', work: true },
  { title: 'Lunch', start: '12:30', end: '13:30', cost: 14.5, paid: '12:50', category: 'Food' },
  { title: 'Client call', start: '15:00', end: '16:00', work: true },
  { title: 'Proposal draft', start: '16:00', end: '17:30', work: true },
  { title: 'Groceries', start: '18:10', end: '19:10', cost: 38.2, paid: '19:00', category: 'Shopping' },
]
const EVENTS = DAY.map((e) => ({ id: e.title, title: e.title, start_time: e.start, end_time: e.end }))
const TASKS = [
  { title: 'Send invoice', priority: 'high', done: '11:40' },
  { title: 'Pay electricity bill', priority: 'medium', done: '17:40' },
  { title: 'Book dentist', priority: 'low' },
]
const length = (e) => (toMinutes(e.end) - toMinutes(e.start)) / 60

/** What the app would show at a given minute of the day. */
function dayAt(now) {
  const passed = (time) => time && toMinutes(time) <= now
  const paid = DAY.filter((e) => passed(e.paid))
  return {
    spent: paid.reduce((sum, e) => sum + e.cost, 0),
    byCategory: paid.map((e) => ({ name: e.category, value: e.cost })),
    worked: DAY.filter((e) => e.work && passed(e.end)).reduce((sum, e) => sum + length(e), 0),
    tasks: TASKS.map((t) => ({ ...t, isDone: !!passed(t.done) })),
    next: DAY.find((e) => toMinutes(e.start) > now),
  }
}
const EVENING = 19 * 60 + 40
const total = dayAt(EVENING)
const doneCount = total.tasks.filter((t) => t.isDone).length
const WEEK = [['Wed', 6], ['Thu', 3.5], ['Fri', 4], ['Sat', 0], ['Sun', 0], ['Mon', 4.5], ['Tue', total.worked]]
const weekTotal = WEEK.reduce((sum, [, h]) => sum + h, 0)

const clamp = (n) => Math.max(0, Math.min(1, n))
const clock = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/* ---------- Scrolling ---------- */

/** Calls `onMove` with 0 to 1 as the element is scrolled through. `measure` turns the element into that number. */
function useScroll(ref, measure, onMove, off) {
  const latest = useRef(onMove)
  latest.current = onMove
  useLayoutEffect(() => {
    if (off) return undefined
    let frame = 0
    const run = () => { frame = 0; if (ref.current) latest.current(clamp(measure(ref.current))) }
    const queue = () => { frame = frame || requestAnimationFrame(run) }
    run()
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', queue)
      window.removeEventListener('resize', queue)
    }
  }, [ref, measure, off])
}
// How far the pinned stage has traveled inside its tall section.
const pinned = (el) => {
  const stage = el.firstElementChild
  return (stage.getBoundingClientRect().top - el.getBoundingClientRect().top) / (el.offsetHeight - stage.offsetHeight)
}
// From just entering the screen to a little above the middle.
const entering = (el) => (window.innerHeight * 0.9 - el.getBoundingClientRect().top) / (window.innerHeight * 0.65)

/** True when scenes should not move: the person asked for less motion, or the screen is too short to pin one. */
function useStill() {
  const { settings } = useUISettings()
  const read = () => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    return settings.reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.innerHeight < 35 * rem
  }
  const [still, setStill] = useState(read)
  useEffect(() => {
    const update = () => setStill(read())
    // The text-size setting reaches <html> in an effect that runs after this one.
    const frame = requestAnimationFrame(update)
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    window.addEventListener('resize', update)
    motion.addEventListener('change', update)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', update)
      motion.removeEventListener('change', update)
    }
  }, [settings.reduceMotion, settings.fontSize])
  return still
}

/* ---------- The product ---------- */

/** The Dashboard, built from the app's own components and shown at one minute of the day. */
function Shot({ now }) {
  const day = dayAt(now)
  const open = day.tasks.filter((t) => !t.isDone).length
  return (
    <div className="shot">
      <div className="shot-nav">
        <div className="brand"><BrandMark /> MyLife</div>
        <ul>{['Dashboard', 'Spending', 'To-do list', 'Work tracker', 'Schedule'].map((name) => <li key={name}>{name}</li>)}</ul>
      </div>
      <div className="shot-main">
        <h3>Tuesday</h3>
        <div className="panel panel-day"><DayStrip events={EVENTS} showNow at={now} /></div>
        <Stats items={[
          { label: 'Spent today', value: money(day.spent) },
          { label: 'Hours today', value: hours(day.worked) },
          { label: 'Open tasks', value: open },
          { label: 'Next', value: day.next ? day.next.start : 'Free' },
        ]}
        />
        <div className="grid-2">
          <div className="panel">
            <h4>Tasks</h4>
            <ul className="shot-tasks">
              {day.tasks.map((t) => (
                <li key={t.title} className={t.isDone ? 'is-done' : ''}>
                  <i>{t.isDone && <Check size={13} strokeWidth={3} />}</i>
                  <span>{t.title}</span>
                  {!t.isDone && <span className={`priority priority-${t.priority}`}>{t.priority}</span>}
                </li>
              ))}
            </ul>
          </div>
          <div className="panel">
            <h4>Spending by category</h4>
            <RankedBars data={day.byCategory} format={money} empty="Nothing spent yet" />
          </div>
        </div>
      </div>
    </div>
  )
}

/** Scales the product to its space. The scene around it turns it in 3D by setting --rise, --turn and --apart. */
function Fit({ label, still, children }) {
  const box = useRef(null)
  const inner = useRef(null)
  useLayoutEffect(() => {
    const fit = () => {
      const { clientWidth, clientHeight } = box.current
      const { offsetWidth, offsetHeight } = inner.current
      const byWidth = clientWidth / offsetWidth
      const scale = Math.min(1.5, still ? byWidth : Math.min(byWidth, clientHeight / offsetHeight))
      inner.current.style.setProperty('--scale', scale)
      box.current.style.height = still ? `${offsetHeight * scale}px` : ''
    }
    const observer = new ResizeObserver(fit)
    observer.observe(box.current)
    observer.observe(inner.current)
    fit()
    return () => observer.disconnect()
  }, [still])
  return (
    <div className="fit" ref={box} role="img" aria-label={label}>
      <div ref={inner} inert="">
        {children}
      </div>
    </div>
  )
}

/* ---------- Scenes ---------- */

const PARTS = [
  { until: 12 * 60, title: 'Morning. See it coming.', text: 'Plans and tasks share one page, so the invoice due today is hard to miss.' },
  { until: 14 * 60, title: 'Midday. Lunch, logged.', text: 'One line is enough. The total updates before the bill leaves the table.' },
  { until: 18 * 60, title: 'Afternoon. Hours that count.', text: 'Log the call and the draft while they are fresh. The day adds itself up.' },
  { until: 24 * 60, title: 'Evening. No guessing.', text: 'What you did, what you spent and what is left. All there.' },
]
const OPENING = 0.14
const START = 7 * 60 + 10

function DayScene({ still, onSignUp }) {
  const ref = useRef(null)
  const [now, setNow] = useState(still ? EVENING : START)
  const [opened, setOpened] = useState(still)
  useScroll(ref, pinned, (p) => {
    const rise = 1 - clamp(p / OPENING)
    const day = clamp((p - OPENING) / (0.94 - OPENING))
    ref.current.style.setProperty('--rise', rise.toFixed(4))
    // The light crosses the page like the sun, and the product turns to follow it.
    ref.current.style.setProperty('--sun', day.toFixed(4))
    ref.current.style.setProperty('--turn', ((day - 0.5) * 2 * (1 - rise)).toFixed(4))
    setOpened(rise < 0.3)
    // The last stretch holds the finished evening on screen for a moment.
    setNow(Math.round(START + day * (EVENING - START)))
  }, still)
  useEffect(() => {
    if (!still) return
    ;['--rise', '--sun', '--turn'].forEach((name) => ref.current.style.removeProperty(name))
    setNow(EVENING)
    setOpened(true)
  }, [still])
  const part = PARTS.findIndex((p) => now < p.until)

  return (
    <section className="pin pin-day" ref={ref}>
      <div className="stage">
        <div className="stage-hero" style={still ? undefined : { opacity: 'calc(var(--rise, 1) * 2.2 - 0.9)', transform: 'translateY(calc((1 - var(--rise, 1)) * -12vh))', visibility: opened ? 'hidden' : undefined }}>
          <h1>Where did today go?</h1>
          <p className="story-sub">Your plans, tasks, hours and spending, on one timeline.</p>
          <div className="story-actions">
            <button type="button" className="btn btn-primary" onClick={onSignUp}>Start free trial</button>
            <a className="story-quiet" href="#demo">Try the demo</a>
          </div>
          <p className="story-hero-note">No card needed.</p>
        </div>
        <div>
          {!still && <p className="stage-time" aria-hidden="true" style={{ opacity: opened ? 1 : 0 }}>{clock(now)}</p>}
          <div className="captions">
            {PARTS.map((p, i) => (
              <div key={p.title} className={opened && i === part ? 'is-on' : ''}><h2>{p.title}</h2><p>{p.text}</p></div>
            ))}
          </div>
        </div>
        <Fit still={still} label="The MyLife dashboard on an example Tuesday: a timeline of the day, spending, hours and tasks.">
          <Shot now={now} />
        </Fit>
      </div>
    </section>
  )
}

const SAY = 'A lunch. A call. A bill. Type one line. MyLife files it for you.'.split(' ')
function Say({ still }) {
  const ref = useRef(null)
  const [lit, setLit] = useState(still ? SAY.length : 0)
  useScroll(ref, entering, (p) => setLit(Math.round(p * SAY.length)), still)
  return (
    <div className="say story-wrap">
      <p ref={ref}>{SAY.map((word, i) => <React.Fragment key={i}><span className={still || i < lit ? 'is-lit' : ''}>{word}</span>{' '}</React.Fragment>)}</p>
    </div>
  )
}

const EXAMPLES = [
  '$14.50 food lunch with Sam',
  '1.5h proposal draft',
  'task Send invoice tomorrow #high',
  'event Client call at 3pm',
]

/** Reads a sentence with the same code the app uses, so the demo cannot promise more than the product does. */
function readSentence(text) {
  const day = (iso) => (iso === todayIso() ? 'Today' : tableDay(iso))
  switch (classifyQuickCapture(text, 'dashboard')) {
    case 'spending': {
      const item = parseQuickSpending(text)
      return ['Saved as an expense', [['Amount', money(item.amount)], ['Category', item.category], ['Note', item.description || 'None'], ['Date', day(item.date)]]]
    }
    case 'work': {
      const item = parseQuickWork(text)
      return ['Saved as work time', [['Work', item.task], ['Time', hours(item.hours)], ['Date', day(item.date)]]]
    }
    case 'schedule': {
      const item = parseQuickSchedule(text)
      return ['Saved to your schedule', [['Event', item.title], ['Time', `${item.start_time} to ${item.end_time}`], ['Date', day(item.date)]]]
    }
    default: {
      const item = parseQuickTodo(text)
      return ['Saved as a task', [['Task', item.title], ['Priority', item.priority[0].toUpperCase() + item.priority.slice(1)], ['Due', item.due_date ? day(item.due_date) : 'No date']]]
    }
  }
}

function TryIt() {
  const [text, setText] = useState(EXAMPLES[0])
  const result = useMemo(() => {
    if (!text.trim()) return { hint: 'Type what happened, or choose an example.' }
    try {
      const [title, rows] = readSentence(text)
      return { title, rows }
    } catch (err) {
      return { hint: err.message }
    }
  }, [text])

  return (
    <div className="try" id="demo" tabIndex={-1}>
      <label htmlFor="try-input">Try the demo. Change the sentence.</label>
      <input id="try-input" type="text" autoComplete="off" maxLength={120} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="try-picks" role="group" aria-label="Examples">
        {EXAMPLES.filter((e) => e !== text).map((e) => (
          <button type="button" key={e} onClick={() => setText(e)}>{e}</button>
        ))}
      </div>
      <div className="try-result" role="status">
        {result.hint ? <p>{result.hint}</p> : (
          <>
            <h3>{result.title}</h3>
            <dl>{result.rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
          </>
        )}
      </div>
      <p className="hint">This is only a demo. Nothing you type here is saved or sent.</p>
    </div>
  )
}

function WeekScene({ still }) {
  const ref = useRef(null)
  useScroll(ref, entering, (p) => ref.current.style.setProperty('--grow', p.toFixed(3)), still)
  useEffect(() => { if (still) ref.current.style.removeProperty('--grow') }, [still])
  return (
    <section className="close-up" id="reports" tabIndex={-1}>
      <div className="story-wrap">
        <h2 className="story-big">{weekTotal} hours. All accounted for.</h2>
        <p className="story-sub">When a client asks what the week looked like, download it as Excel or PDF.</p>
        <ul className="week" ref={ref} aria-label="Hours worked in the last 7 days">
          {WEEK.map(([day, h]) => (
            <li key={day}><b>{hours(h)}</b><i style={{ '--h': h }} aria-hidden="true" /><span>{day}</span></li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** The dashboard floats apart in layers and comes together as the page scrolls. */
function LayersScene({ still }) {
  const ref = useRef(null)
  useScroll(ref, pinned, (p) => ref.current.style.setProperty('--apart', (1 - clamp((p - 0.12) / 0.7)).toFixed(4)), still)
  useEffect(() => { if (still) ref.current.style.removeProperty('--apart') }, [still])
  return (
    <section className="pin pin-layers" id="dashboard" tabIndex={-1} ref={ref}>
      <div className="stage">
        <div className="captions">
          <div className="is-on">
            <h2>Many parts. One day.</h2>
            <p>Your timeline, totals, tasks and spending come together on one page.</p>
          </div>
        </div>
        <Fit still={still} label="The parts of the MyLife dashboard coming together into one page."><Shot now={EVENING} /></Fit>
      </div>
    </section>
  )
}

const COMFORTS = [['is-big', 'Bigger text'], ['is-contrast', 'High contrast'], ['is-font', 'Dyslexia-friendly font']]
function ComfortScene() {
  const [on, setOn] = useState(['is-big'])
  const toggle = (id) => setOn((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))
  return (
    <section className="close-up" id="accessibility" tabIndex={-1}>
      <div className="story-wrap">
        <h2 className="story-big">Made for every pair of eyes.</h2>
        <p className="story-sub">Change how it reads, or have the page read to you. Flip a switch and see.</p>
        <div className="comfort">
          <div className={`comfort-sample ${on.join(' ')}`}>
            {DAY.filter((e) => e.cost).map((e) => <strong key={e.title}>{e.title}, {money(e.cost)}</strong>)}
            <span>You have spent {money(total.spent)} today.</span>
          </div>
          <div>
            {COMFORTS.map(([id, label]) => (
              <button type="button" key={id} className="a11y-row" role="switch" aria-checked={on.includes(id)} onClick={() => toggle(id)}>
                <span>{label}</span>
                <span className="switch" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

const FROM = 7
const SPAN = 13
/** The whole day drawn to scale, with what each part cost or took. */
function DayLine() {
  return (
    <>
      <div className="line-hours" aria-hidden="true">
        {[7, 10, 13, 16, 20].map((h) => <span key={h} style={{ left: `${((h - FROM) / SPAN) * 100}%` }}>{clock(h * 60)}</span>)}
      </div>
      <ul className="line-track">
        {DAY.map((e) => (
          <li
            key={e.title}
            className="line-block"
            style={{ left: `${((toMinutes(e.start) / 60 - FROM) / SPAN) * 100}%`, width: `${(length(e) / SPAN) * 100}%`, '--len': length(e) }}
          >
            <strong>{e.title}</strong>
            <span>{e.cost ? money(e.cost) : e.work ? hours(length(e)) : e.start}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

const LINKS = [['#demo', 'Demo'], ['#reports', 'Weekly report'], ['#dashboard', 'Dashboard'], ['#accessibility', 'Accessibility']]
const PageLinks = () => <ul>{LINKS.map(([to, label]) => <li key={to}><a href={to}>{label}</a></li>)}</ul>

/** The signed-out page: the product stays on screen and scrolling moves the day along. */
export default function Landing({ tools }) {
  const { sessionExpired, resetToken } = useAuth()
  const { settings } = useUISettings()
  const [mode, setMode] = useState(resetToken ? 'reset' : sessionExpired ? 'login' : null)
  const still = useStill()
  const signUp = () => setMode('register')
  const signIn = () => setMode('login')

  return (
    <div className={`story ${still ? 'is-still' : ''}`} data-theme={settings.highContrast ? undefined : 'light'}>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="story-bar">
        <div className="story-wrap">
          <div className="brand"><BrandMark /> MyLife</div>
          <nav className="story-nav" aria-label="On this page"><PageLinks /></nav>
          {tools}
          <button type="button" className="btn btn-outline" onClick={signIn}>Sign in</button>
          <button type="button" className="btn btn-primary story-create" onClick={signUp}>Start free trial</button>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        <DayScene still={still} onSignUp={signUp} />
        <section>
          <Say still={still} />
          <div className="story-wrap story-try"><TryIt /></div>
        </section>
        <WeekScene still={still} />
        <LayersScene still={still} />
        <ComfortScene />
        <section className="story-close">
          <div className="story-wrap">
            <h2 className="story-big">So that’s where it went.</h2>
            <figure>
              <figcaption>One Tuesday, in MyLife</figcaption>
              <DayLine />
            </figure>
            <p className="story-sums">
              <span><b>{hours(total.worked)}</b> worked</span>
              <span><b>{money(total.spent)}</b> spent</span>
              <span><b>{doneCount} of {TASKS.length}</b> tasks done</span>
            </p>
            <div className="story-end">
              <div>
                <h3>Tomorrow can look like this too.</h3>
                <div className="story-actions">
                  <button type="button" className="btn btn-primary" onClick={signUp}>Start free trial</button>
                  <button type="button" className="story-quiet" onClick={signIn}>Sign in</button>
                </div>
              </div>
              <ul>
                <li>Your account shows only your own data.</li>
                <li>Download your data as Excel or PDF whenever you want.</li>
                <li>If you use Google, you can copy your data to Sheets and see your Calendar in MyLife.</li>
              </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className="story-foot">
        <div className="story-wrap">
          <div className="foot-about">
            <div className="brand"><BrandMark /> MyLife</div>
            <p>Your plans, tasks, hours and spending, on one timeline.</p>
          </div>
          <nav aria-labelledby="foot-explore">
            <h2 id="foot-explore">Explore</h2>
            <PageLinks />
          </nav>
          <div>
            <h2>Get started</h2>
            <ul>
              <li><button type="button" onClick={signUp}>Start free trial</button></li>
              <li><button type="button" onClick={signIn}>Sign in</button></li>
            </ul>
          </div>
          <p className="foot-note"><span>© 2026 MyLife</span><span>The day on this page is an example.</span></p>
        </div>
      </footer>

      <SignInDialog mode={mode} setMode={setMode} />
    </div>
  )
}
