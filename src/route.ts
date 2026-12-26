import { useCallback, useEffect, useState } from 'react'
import { getTheme, isReady, tabsOf, type Tab } from './content/lines.ts'
import type { Theme } from './content/types.ts'

/** The home page, or one tab of a theme. */
export type Route = { theme: string; tab: Tab } | null

/** Themes with phrases start there; the others start with sentences. */
export const defaultTab = (theme: Theme): Tab => (theme.phrases ? 'phrases' : 'sentences')

/** "#/pool-pull/sentences" → that tab; an unknown theme → home, an unknown tab → the theme's default one. */
export function parseRoute(hash: string): Route {
  const [, id = '', wanted] = hash.replace(/^#/, '').split('/')
  const theme = getTheme(id)
  if (!theme || !isReady(theme)) return null
  return { theme: id, tab: tabsOf(theme).find((t) => t === wanted) ?? defaultTab(theme) }
}

export const toHash = (route: Route): string => (route ? `#/${route.theme}/${route.tab}` : '#/')

/** The page in the address bar, so Back, reload and links work. */
export function useRoute(): [Route, (route: Route) => void] {
  const [route, setRoute] = useState(() => parseRoute(location.hash))
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  const go = useCallback((next: Route) => {
    location.hash = toHash(next)
  }, [])
  return [route, go]
}
