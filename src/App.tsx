import { useCallback, useEffect, useRef, useState } from 'react'
import { canRecord } from './audio.ts'
import { DrawerTransition } from './components/DrawerTransition.tsx'
import { Home } from './components/Home.tsx'
import { OwnText } from './components/OwnText.tsx'
import { SettingsDrawer } from './components/SettingsDrawer.tsx'
import { ShortcutHelp } from './components/ShortcutHelp.tsx'
import { ThemePage } from './components/ThemePage.tsx'
import { SettingsIcon } from './components/icons.tsx'
import { getTheme } from './content/lines.ts'
import { applyFonts } from './fonts.ts'
import { useRoute } from './route.ts'
import { useSettings } from './settings.ts'
import { stepRate, withKey } from './shortcuts.ts'
import { applyTheme } from './themes.ts'
import { useShortcuts } from './useShortcuts.ts'

export default function App() {
  const [settings, update] = useSettings()
  const [route, go] = useRoute()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const settingsButton = useRef<HTMLButtonElement>(null)
  // Stable, so the drawer's focus effect doesn't rerun on every render.
  const closeSettings = useCallback(() => {
    setSettingsOpen(false)
    settingsButton.current?.focus()
  }, [])

  useEffect(() => applyTheme(settings.theme), [settings.theme])
  useEffect(() => applyFonts(settings.fonts), [settings.fonts])
  const own = route === 'own'
  const themeId = own ? undefined : route?.theme
  useEffect(() => {
    const name = own ? 'Your own text' : themeId && getTheme(themeId)?.name
    document.title = name ? `${name} · Shadowing` : 'Shadowing'
    window.scrollTo(0, 0)
  }, [themeId, own])

  const showHelp = () => {
    setSettingsOpen(false)
    setHelpOpen((o) => !o)
  }
  const keys = useShortcuts(
    settings.shortcuts,
    helpOpen
      ? { showHelp }
      : {
          toggleSettings: () => (settingsOpen ? closeSettings() : setSettingsOpen(true)),
          toggleRecord: () => {
            if (canRecord()) update({ record: !settings.record })
          },
          toggleIpa: () => update({ showIpa: !settings.showIpa }),
          speedUp: () => update({ rate: stepRate(settings.rate, 1) }),
          speedDown: () => update({ rate: stepRate(settings.rate, -1) }),
          home: () => {
            setSettingsOpen(false)
            go(null)
          },
          blur: () => {
            if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
            setSettingsOpen(false)
          },
          showHelp,
        },
  )

  return (
    <div className="page">
      <header className="top">
        <a className="wordmark" href="#/" title={withKey('All themes', keys.home)}>
          <img className="logo" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="30" height="30" />
          <span>/ˈʃædəʊɪŋ/</span>
          <span className="sr-only">Shadowing, all themes</span>
        </a>
        <button
          type="button"
          ref={settingsButton}
          className="icon-button"
          aria-label="Settings"
          aria-expanded={settingsOpen}
          title={withKey('Settings', keys.toggleSettings)}
          onClick={() => setSettingsOpen(true)}
        >
          <SettingsIcon />
        </button>
      </header>

      {route === 'own' ? (
        <OwnText settings={settings} keysOn={!settingsOpen && !helpOpen} onChange={update} />
      ) : route ? (
        <ThemePage
          id={route.theme}
          tab={route.tab}
          settings={settings}
          keysOn={!settingsOpen && !helpOpen}
          onTab={(tab) => go({ theme: route.theme, tab })}
          onChange={update}
        />
      ) : (
        <Home pinned={settings.pinned} onPin={(pinned) => update({ pinned })} />
      )}

      {helpOpen && <ShortcutHelp bindings={keys} onClose={() => setHelpOpen(false)} />}
      <DrawerTransition open={settingsOpen}>
        <SettingsDrawer settings={settings} onChange={update} onClose={closeSettings} />
      </DrawerTransition>
    </div>
  )
}
