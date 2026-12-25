import React from 'react'

/** Three blocks on a timeline, the same idea as the day strip. */
export default function BrandMark({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="6" fill="var(--brand-bg)" />
      <rect x="6" y="7" width="9" height="3.5" rx="1" fill="var(--brand-fg)" />
      <rect x="11" y="12.25" width="11" height="3.5" rx="1" fill="var(--brand-fg)" />
      <rect x="8" y="17.5" width="7" height="3.5" rx="1" fill="var(--brand-fg)" />
    </svg>
  )
}
