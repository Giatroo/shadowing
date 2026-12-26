import { useState } from 'react'
import { isReady, THEMES } from '../content/lines.ts'
import { GROUPS } from '../content/themes.ts'
import type { Theme } from '../content/types.ts'
import { defaultTab, toHash } from '../route.ts'
import { Segmented } from './Segmented.tsx'
import { StarIcon } from './icons.tsx'

interface Props {
  pinned: readonly string[]
  onPin: (pinned: string[]) => void
}

const FILTERS = [{ id: 'All', name: 'All' }, ...GROUPS.map((g) => ({ id: g.name, name: g.name }))]

/** Every theme in its group, with the pinned ones on top. */
export function Home({ pinned, onPin }: Props) {
  const [filter, setFilter] = useState('All')
  const all = filter === 'All'
  const mine = pinned.map((id) => THEMES.find((t) => t.id === id)).filter((t): t is Theme => t !== undefined && isReady(t))
  const groups = GROUPS.filter((g) => all || g.name === filter).map((g) => ({
    name: g.name,
    // Pinned themes already stand on top, and the ones still to come go last.
    themes: g.themes.filter((t) => !all || !mine.includes(t)).toSorted((a, b) => Number(isReady(b)) - Number(isReady(a))),
  }))
  if (all && mine.length) groups.unshift({ name: 'Your sounds', themes: mine })

  const card = (theme: Theme) => {
    const text = (
      <>
        <span className="card-title">
          <span className="card-name">{theme.name}</span>
          {theme.ipa && <span className="card-ipa">{theme.ipa}</span>}
        </span>
        <span className="card-examples">{theme.examples}</span>
      </>
    )
    if (!isReady(theme)) {
      return (
        <li key={theme.id} className="card is-soon">
          <div className="card-main">{text}</div>
          <span className="card-soon">Soon</span>
        </li>
      )
    }
    const on = pinned.includes(theme.id)
    return (
      <li key={theme.id} className="card">
        <a className="card-main" href={toHash({ theme: theme.id, tab: defaultTab(theme) })}>{text}</a>
        <button
          type="button"
          className="icon-button card-pin"
          aria-label={`Keep ${theme.name} in Your sounds`}
          title={on ? 'Remove from Your sounds' : 'Add to Your sounds'}
          aria-pressed={on}
          onClick={() => onPin(on ? pinned.filter((id) => id !== theme.id) : [...pinned, theme.id])}
        >
          <StarIcon filled={on} />
        </button>
      </li>
    )
  }

  return (
    <main className="home">
      <div className="home-head">
        <h1>Pick a sound to practise</h1>
        <Segmented label="Show" options={FILTERS} value={filter} onChange={setFilter} />
      </div>
      <div className="card own-card">
        <a className="card-main" href={toHash('own')}>
          <span className="card-name">Your own text</span>
          <span className="card-examples">Paste any English and practise it line by line</span>
        </a>
      </div>
      {groups.filter((g) => g.themes.length).map((g) => (
        <section key={g.name} className="home-group">
          <h2>{g.name}</h2>
          <ul className="cards">{g.themes.map(card)}</ul>
        </section>
      ))}
    </main>
  )
}
