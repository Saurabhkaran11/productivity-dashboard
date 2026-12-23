// Slice labels show only the value. The legend names each slice, and long
// names such as "Entertainment" would be cut off at the edge of the card.

export const countLabel = ({ value }) => value

export const hoursLabel = ({ value }) => `${Number(value).toFixed(1)}h`

// Slices under 4% are skipped so their labels do not overlap; the tooltip still shows them.
export const percentLabel = ({ percent }) => (percent >= 0.04 ? `${Math.round(percent * 100)}%` : null)
