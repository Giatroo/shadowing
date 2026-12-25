import { RATES } from '../shortcuts.ts'

interface Props {
  rate: number
  onChange: (rate: number) => void
  /** Accessible name */
  label?: string
  title?: string
  /** Show the name beside the slider, where no heading says it */
  named?: boolean
}

/** Speed as a four-step slider (0.5× to 1.25×) with the current speed beside it. */
export function SpeedSlider({ rate, onChange, label = 'Speed', title, named }: Props) {
  const found = RATES.findIndex((r) => r === rate)
  const index = found === -1 ? RATES.indexOf(1) : found
  const text = `${RATES[index]}×`
  return (
    <span className="speed" title={title}>
      {named && <span className="speed-label" aria-hidden="true">{label}</span>}
      <input
        type="range"
        min={0}
        max={RATES.length - 1}
        step={1}
        value={index}
        aria-label={label}
        aria-valuetext={text}
        onChange={(e) => onChange(RATES[Number(e.target.value)])}
      />
      <span className="speed-value" aria-hidden="true">{text}</span>
    </span>
  )
}
