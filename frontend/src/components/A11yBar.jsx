import React, { useEffect, useRef, useState } from 'react'
import { Accessibility, HelpCircle, Mic, Volume2 } from 'lucide-react'
import { useUISettings } from '../context/SettingsContext'

const FONT_STEPS = [0.85, 1, 1.15, 1.3, 1.45]

const TOGGLES = [
  { key: 'highContrast', label: 'High contrast' },
  { key: 'dyslexiaFont', label: 'Dyslexia-friendly font' },
  { key: 'bigButtons', label: 'Larger buttons' },
  { key: 'reduceMotion', label: 'Reduce movement' },
]

/** Accessibility menu, plus the help button. */
export default function A11yBar({
  speak, listening, toggleListening, voiceSupported, onOpenHelp, onAnnounce,
}) {
  const { settings, update } = useUISettings()
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const buttonRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const bumpFont = (dir) => {
    const nearest = FONT_STEPS.reduce((best, step, i) => (
      Math.abs(step - settings.fontSize) < Math.abs(FONT_STEPS[best] - settings.fontSize) ? i : best
    ), 0)
    update({ fontSize: FONT_STEPS[Math.max(0, Math.min(FONT_STEPS.length - 1, nearest + dir))] })
    speak?.(dir > 0 ? 'Text size increased' : 'Text size decreased')
  }

  const toggle = ({ key, label }) => {
    const next = !settings[key]
    update({ [key]: next })
    speak?.(`${label} ${next ? 'on' : 'off'}`)
  }

  return (
    <div className="a11y" ref={rootRef}>
      <button
        type="button"
        ref={buttonRef}
        className="icon-btn"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="a11y-menu"
        aria-label="Accessibility options"
        title="Accessibility options"
      >
        <Accessibility size={19} aria-hidden="true" />
      </button>
      <button type="button" className="icon-btn" onClick={onOpenHelp} aria-label="Help" title="Help">
        <HelpCircle size={19} aria-hidden="true" />
      </button>

      {open && (
        <div className="a11y-menu" id="a11y-menu" role="group" aria-label="Accessibility options">
          <div className="a11y-row">
            <span>Text size</span>
            <span className="a11y-size">
              <button type="button" onClick={() => bumpFont(-1)} aria-label="Make text smaller">A−</button>
              <button type="button" onClick={() => update({ fontSize: 1 })} aria-label="Reset text size">
                {Math.round(settings.fontSize * 100)}%
              </button>
              <button type="button" onClick={() => bumpFont(1)} aria-label="Make text bigger">A+</button>
            </span>
          </div>
          {TOGGLES.map((item) => (
            <button
              type="button"
              key={item.key}
              className="a11y-row"
              role="switch"
              aria-checked={!!settings[item.key]}
              onClick={() => toggle(item)}
            >
              <span>{item.label}</span>
              <span className="switch" aria-hidden="true" />
            </button>
          ))}
          <div className="a11y-voice">
            <button type="button" className="btn btn-outline btn-small" onClick={() => onAnnounce?.()}>
              <Volume2 size={15} aria-hidden="true" /> Read page aloud
            </button>
            {voiceSupported && (
              <button
                type="button"
                className={`btn btn-small ${listening ? 'btn-primary' : 'btn-outline'}`}
                onClick={toggleListening}
                aria-pressed={!!listening}
              >
                <Mic size={15} aria-hidden="true" /> {listening ? 'Listening' : 'Navigate by voice'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
