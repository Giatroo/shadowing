/** The text the user last typed, pasted or sent here, kept in this browser. */
import { useSyncExternalStore } from 'react'
import { MAX_CHARS } from './own.ts'

const STORAGE_KEY = 'shadowing:own-text'

/** The text in a link from another site, "#text=Hello%20there", or null when there is none to read. */
export function textInHash(hash: string): string | null {
  if (!hash.startsWith('#text=')) return null
  try {
    return decodeURIComponent(hash.slice('#text='.length)).slice(0, MAX_CHARS)
  } catch {
    return null
  }
}

const read = (): string => {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

let current = typeof window === 'undefined' ? '' : read()
const listeners = new Set<() => void>()

export function setOwnText(text: string): void {
  current = text
  try {
    localStorage.setItem(STORAGE_KEY, text)
  } catch {
    // Storage can be unavailable; the text then lasts for this visit only.
  }
  listeners.forEach((l) => l())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useOwnText = (): string => useSyncExternalStore(subscribe, () => current)

/** Takes in text sent by a link, and gives the page its usual address so that a reload keeps later edits. */
function receive(): void {
  if (!location.hash.startsWith('#text=')) return
  const text = textInHash(location.hash)
  if (text !== null) setOwnText(text)
  history.replaceState(null, '', '#/own')
}

// Loaded before the app reads the address, so the app only ever sees the usual one.
if (typeof window !== 'undefined') {
  receive()
  window.addEventListener('hashchange', receive)
}
