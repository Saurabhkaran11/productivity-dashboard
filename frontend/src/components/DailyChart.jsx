import React from 'react'
import {
  ResponsiveContainer, ComposedChart, Area, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts'
import { monthLabel, shortDay, tableDay, timeline } from '../utils/format'
import { Empty } from './ui'

/**
 * Totals over time, by day or (for long ranges) by month, drawn as a bar, line or area.
 * `data` is [{ name: ISO date, value }].
 */
export default function DailyChart({ data, kind = 'bar', format, axisFormat = format, series, tone = 1, height = 240, empty }) {
  if (!data.length) return <Empty>{empty}</Empty>
  const { rows, monthly } = timeline(data)
  const color = `var(--data-${tone})`
  // A single day has no line to draw, so it needs a visible point.
  const point = { r: 4, fill: color, stroke: 'var(--surface)', strokeWidth: 2 }
  const mark = {
    dataKey: 'value', stroke: color, strokeWidth: 2, isAnimationActive: false, activeDot: { ...point, r: 5 },
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="name" scale={kind === 'bar' ? 'band' : 'point'} padding={kind === 'bar' ? undefined : { left: 12, right: 12 }} tickFormatter={monthly ? monthLabel : shortDay} tickLine={false} axisLine={false} minTickGap={16} tickMargin={8} />
        <YAxis tickFormatter={axisFormat} tickLine={false} axisLine={false} width={56} />
        <Tooltip
          cursor={kind === 'bar' ? { fill: 'var(--surface-2)' } : { stroke: 'var(--border-strong)' }}
          labelFormatter={monthly ? monthLabel : tableDay}
          formatter={(value) => [format(value), series]}
        />
        {kind === 'bar' && <Bar dataKey="value" fill={color} radius={[3, 3, 0, 0]} maxBarSize={36} isAnimationActive={false} />}
        {kind === 'line' && <Line {...mark} type="linear" dot={rows.length <= 31 ? point : false} />}
        {kind === 'area' && <Area {...mark} type="linear" fill={color} fillOpacity={0.16} dot={rows.length === 1 ? point : false} />}
      </ComposedChart>
    </ResponsiveContainer>
  )
}
