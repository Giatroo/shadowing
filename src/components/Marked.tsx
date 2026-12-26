import type { Segment } from '../content/lines.ts'

const MARK = ['', 'mark-1', 'mark-2']

/** A word with its marked letters or symbols coloured. */
export const Marked = ({ segments }: { segments: readonly Segment[] }) =>
  segments.map((s, i) => (s.mark ? <span key={i} className={MARK[s.mark]}>{s.text}</span> : s.text))

/** An IPA word between slashes, with its punctuation after them. */
export function MarkedIpa({ segments, spoken }: { segments: readonly Segment[]; spoken?: boolean }) {
  const last = segments[segments.length - 1]
  const [, body, end] = /^(.*?)([.,?!;:…]*)$/.exec(last.text)!
  return (
    <span className={spoken ? 'is-spoken' : undefined}>
      <span className="slash">/</span>
      <Marked segments={[...segments.slice(0, -1), { ...last, text: body }]} />
      <span className="slash">/</span>
      {end}
    </span>
  )
}
