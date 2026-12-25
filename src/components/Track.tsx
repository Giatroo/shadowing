import { BARS } from '../audio.ts'
import { PlayIcon } from './icons.tsx'

interface Props {
  label: string
  who: 'voice' | 'you'
  /** Loudness per bar; without it the track is a flat line. */
  bars?: readonly number[]
  /** How much has played, 0 to 1 */
  progress: number
  play: { label: string; title: string; disabled: boolean; run: () => void }
}

/** One line of sound: its name, a drawing of its loudness that fills as it plays, and a play button. */
export function Track({ label, who, bars, progress, play }: Props) {
  return (
    <div className="track" data-who={who}>
      <span className="track-label">{label}</span>
      <div className="bars" aria-hidden="true">
        {Array.from({ length: BARS }, (_, i) => (
          <i
            key={i}
            className={[bars && 'has-sound', i / BARS < progress && 'is-played'].filter(Boolean).join(' ')}
            style={{ height: bars ? 4 + bars[i] * 34 : 3 }}
          />
        ))}
      </div>
      <button type="button" className="icon-button" aria-label={play.label} title={play.title} disabled={play.disabled} onClick={play.run}>
        <PlayIcon />
      </button>
    </div>
  )
}
