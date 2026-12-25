import React from 'react'
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts'
import { Empty } from './ui'

const SLOTS = 8
const NEUTRAL = 'var(--mute)'

/**
 * Shares of a whole. `data` is [{ name, value }].
 *
 * Colors belong to names, not to rank, so a slice keeps its color when the
 * period changes: pass `order` (every possible name) or `colors` (name -> CSS
 * color). The legend is plain text, so nothing depends on color alone.
 */
export default function DonutChart({ data, format, order, colors, center, centerLabel, empty }) {
  let slices = data.filter((d) => d.value > 0)
  if (!slices.length) return <Empty>{empty}</Empty>

  const total = slices.reduce((sum, d) => sum + d.value, 0)
  if (slices.length > SLOTS) {
    const ranked = [...slices].sort((a, b) => b.value - a.value)
    const rest = ranked.slice(SLOTS - 1)
    slices = [...ranked.slice(0, SLOTS - 1), {
      name: `${rest.length} more`, value: rest.reduce((sum, d) => sum + d.value, 0), color: NEUTRAL,
    }]
  }
  const names = order || slices.filter((d) => !d.color).map((d) => d.name).sort()
  const place = (name) => (names.includes(name) ? names.indexOf(name) : names.length)
  slices = [...slices]
    .sort((a, b) => place(a.name) - place(b.name))
    .map((d) => ({ ...d, color: d.color || colors?.[d.name] || (place(d.name) < SLOTS ? `var(--cat-${place(d.name) + 1})` : NEUTRAL) }))

  // Two shares are rounded together so they always add up to 100%.
  const share = (i) => (slices.length === 2 && i === 1 ? 100 - share(0) : Math.round((slices[i].value / total) * 100))

  return (
    <div className="donut">
      <div className="donut-chart">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="var(--surface)" strokeWidth={slices.length > 1 ? 2 : 0} isAnimationActive={false} rootTabIndex={-1}>
              {slices.map((d) => <Cell key={d.name} fill={d.color} />)}
            </Pie>
            <Tooltip formatter={(value, name) => [format(value), name]} wrapperStyle={{ zIndex: 2 }} />
          </PieChart>
        </ResponsiveContainer>
        <p className="donut-center"><strong>{center}</strong>{centerLabel && <span>{centerLabel}</span>}</p>
      </div>
      <ul className="legend">
        {slices.map((d, i) => (
          <li key={d.name}>
            <i style={{ background: d.color }} aria-hidden="true" />
            <span>{d.name}</span>
            <b>{share(i)}%</b>
          </li>
        ))}
      </ul>
    </div>
  )
}
