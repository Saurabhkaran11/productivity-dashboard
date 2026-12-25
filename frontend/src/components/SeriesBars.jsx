import React from 'react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts'

/** Several series side by side, or `stacked`. `series` is [{ key, label, color }]. */
export default function SeriesBars({ data, series, stacked = false, labelFormat, tooltipLabel = labelFormat, height = 240 }) {
  return (
    <>
      <ul className="legend legend-row">
        {series.map((s) => <li key={s.key}><i style={{ background: s.color }} aria-hidden="true" /><span>{s.label}</span></li>)}
      </ul>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={2}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="name" tickFormatter={labelFormat} tickLine={false} axisLine={false} minTickGap={16} tickMargin={8} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} />
          <Tooltip cursor={{ fill: 'var(--surface-2)' }} labelFormatter={tooltipLabel} />
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} stackId={stacked ? 'all' : undefined} stroke={stacked ? 'var(--surface)' : undefined} strokeWidth={stacked ? 1 : 0} radius={stacked ? 0 : [3, 3, 0, 0]} maxBarSize={32} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </>
  )
}
