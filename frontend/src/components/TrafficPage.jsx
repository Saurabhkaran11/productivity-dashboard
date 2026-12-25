import React, { useEffect, useState } from 'react'
import { getTraffic } from '../utils/api'
import { plural, shortDay, tableDay } from '../utils/format'
import DonutChart from './DonutChart'
import SeriesBars from './SeriesBars'
import { Empty, LoadError, PageHeader, Panel, RankedBars, Stats } from './ui'

const RANGES = [7, 30, 90]
const REFRESH_MS = 60000
// Fixed order, so each browser keeps its color. Matches backend/traffic.py.
const BROWSERS = ['Chrome', 'Safari', 'Firefox', 'Edge', 'Opera', 'Samsung Internet', 'Other']
const PAGE_NAMES = {
  login: 'Sign in', dashboard: 'Dashboard', spending: 'Spending', todos: 'To-do list', work: 'Work tracker',
  schedule: 'Schedule', google: 'My Google', export: 'Export', settings: 'Settings', traffic: 'Browser traffic',
}
const count = (value) => value.toLocaleString()
const share = (part, whole) => `${whole ? Math.round((part / whole) * 100) : 0}%`

/** One row per day in the range, including days without visits. */
function dailyRows({ start, end, by_day: byDay }) {
  const rows = []
  for (let t = Date.parse(start); t <= Date.parse(end); t += 86400000) {
    rows.push({ name: new Date(t).toISOString().slice(0, 10) })
  }
  const index = Object.fromEntries(rows.map((row) => [row.name, row]))
  byDay.forEach((d) => { if (index[d.day]) index[d.day][d.browser] = d.visits })
  return rows
}

export default function TrafficPage() {
  const [days, setDays] = useState(30)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    async function load() {
      try {
        const res = await getTraffic(days)
        if (!current) return
        setData(res.data)
        setError('')
      } catch (err) {
        if (!current) return
        console.error('Failed to load traffic:', err)
        setError(err.response?.status === 403
          ? 'Your account cannot see traffic. Ask an administrator for access.'
          : 'Traffic could not be loaded.')
      }
    }
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => { current = false; clearInterval(timer) }
  }, [days, attempt])

  const header = (
    <PageHeader title="Browser traffic" description="Visits to MyLife from every account, by browser. Updates every minute.">
      <div className="segmented" role="group" aria-label="Period">
        {RANGES.map((range) => (
          <button type="button" key={range} aria-pressed={days === range} onClick={() => setDays(range)}>{range} days</button>
        ))}
      </div>
    </PageHeader>
  )
  const alert = error && <LoadError message={error} onRetry={() => setAttempt((n) => n + 1)} />
  if (!data) return <>{header}{alert || <Empty>Loading</Empty>}</>

  const browsers = data.by_browser
  const visits = browsers.reduce((sum, b) => sum + b.visits, 0)
  const views = browsers.reduce((sum, b) => sum + b.views, 0)
  const top = browsers[0]
  const mobile = data.by_device.filter((d) => d.name !== 'Desktop').reduce((sum, d) => sum + d.visits, 0)
  const series = BROWSERS
    .map((name, i) => ({ key: name, label: name, color: name === 'Other' ? 'var(--mute)' : `var(--cat-${i + 1})` }))
    .filter((s) => browsers.some((b) => b.name === s.key))
  const none = 'No visits recorded in this period.'

  return (
    <>
      {header}
      {alert}
      <Stats
        label="Traffic summary"
        items={[
          { label: 'Visits', value: count(visits), detail: `Last ${data.days} days` },
          { label: 'Page views', value: count(views), detail: visits ? `${(views / visits).toFixed(1)} per visit` : undefined },
          { label: 'Top browser', value: top?.name || 'None', detail: top && `${share(top.visits, visits)} of visits` },
          { label: 'Phone and tablet', value: share(mobile, visits), detail: plural(mobile, 'visit') },
        ]}
      />

      <Panel title="Visits per day">
        {visits ? <SeriesBars data={dailyRows(data)} series={series} stacked labelFormat={shortDay} tooltipLabel={tableDay} height={280} /> : <Empty>{none}</Empty>}
      </Panel>

      <div className="grid-3">
        <Panel title="Share by browser">
          <DonutChart
            data={browsers.map((b) => ({ name: b.name, value: b.visits }))}
            format={count}
            order={BROWSERS}
            colors={{ Other: 'var(--mute)' }}
            center={count(visits)}
            centerLabel={visits === 1 ? 'visit' : 'visits'}
            empty={none}
          />
        </Panel>
        <Panel title="Visits by device">
          <RankedBars data={data.by_device.map((d) => ({ name: d.name, value: d.visits }))} format={count} empty={none} />
        </Panel>
        <Panel title="Most viewed pages">
          <RankedBars data={data.by_page.map((p) => ({ name: PAGE_NAMES[p.name] || p.name, value: p.views }))} format={count} limit={6} empty={none} />
        </Panel>
      </div>

      <Panel title="Browsers" flush>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>Browser</th><th className="num">Visits</th><th className="num">Share</th><th className="num">Page views</th><th>Last seen</th></tr>
            </thead>
            <tbody>
              {browsers.length === 0 ? <tr><td colSpan="5" className="table-empty">{none}</td></tr> : browsers.map((b) => (
                <tr key={b.name}>
                  <td className="strong">{b.name}</td>
                  <td className="num">{count(b.visits)}</td>
                  <td className="num">{share(b.visits, visits)}</td>
                  <td className="num">{count(b.views)}</td>
                  <td className="nowrap">{tableDay(b.last_seen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <p className="footnote">MyLife counts totals only. It does not save who visited, their IP address or the full browser details. Browsers built on Chrome, such as Brave, count as Chrome. Days are in UTC.</p>
    </>
  )
}
