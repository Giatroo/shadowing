import { useId, useState } from 'react'
import { snap } from '../fonts.ts'

/** A number box with − and + buttons. */
export function Stepper({ label, value, range, unit, disabled, onChange }: {
  label: string
  value: number
  range: { min: number; max: number; step: number }
  unit?: string
  disabled?: boolean
  onChange: (v: number) => void
}) {
  const id = useId()
  const [draft, setDraft] = useState(String(value))
  // Show a value that changed from outside (a step, Reset) in place of the draft.
  const [shown, setShown] = useState(value)
  if (shown !== value) {
    setShown(value)
    setDraft(String(value))
  }
  const clamp = (v: number) => snap(v, range)
  const commit = () => {
    const v = Number(draft)
    if (draft.trim() === '' || !Number.isFinite(v)) setDraft(String(value))
    else if (clamp(v) === value) setDraft(String(value))
    else onChange(clamp(v))
  }
  const step = (dir: 1 | -1) => onChange(clamp(value + dir * range.step))
  return (
    <div className="stepper-row">
      <label htmlFor={id}>{label}</label>
      <div className={`stepper${disabled ? ' is-disabled' : ''}`}>
        <button type="button" tabIndex={-1} aria-label={`Decrease ${label.toLowerCase()}`} disabled={disabled || value <= range.min} onClick={() => step(-1)}>
          −
        </button>
        <input
          id={id}
          type="number"
          inputMode="decimal"
          {...range}
          value={draft}
          disabled={disabled}
          onChange={(e) => {
            setDraft(e.target.value)
            // The arrow keys and the mouse wheel give whole steps; apply those straight away.
            const v = Number(e.target.value)
            if (e.target.value !== '' && Number.isFinite(v) && v === clamp(v)) onChange(v)
          }}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
        <span className="stepper-unit" aria-hidden="true">{unit}</span>
        <button type="button" tabIndex={-1} aria-label={`Increase ${label.toLowerCase()}`} disabled={disabled || value >= range.max} onClick={() => step(1)}>
          +
        </button>
      </div>
    </div>
  )
}
