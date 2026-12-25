import React from 'react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts'
import { monthLabel, shortDay, tableDay, timeline } from '../utils/format'
import { Empty } from './ui'

/** Totals over time, by day or (for long ranges) by month. `data` is [{ name: ISO date, value }]. */
export default function DailyChart({ data, format, axisFormat = format, series, tone = 1, height = 240, empty }) {
  if (!data.length) return <Empty>{empty}</Empty>
  const { rows, monthly } = timeline(data)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="name" tickFormatter={monthly ? monthLabel : shortDay} tickLine={false} axisLine={false} minTickGap={16} tickMargin={8} />
        <YAxis tickFormatter={axisFormat} tickLine={false} axisLine={false} width={56} />
        <Tooltip
          cursor={{ fill: 'var(--surface-2)' }}
          labelFormatter={monthly ? monthLabel : tableDay}
          formatter={(value) => [format(value), series]}
        />
        <Bar dataKey="value" fill={`var(--data-${tone})`} radius={[3, 3, 0, 0]} maxBarSize={36} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}
