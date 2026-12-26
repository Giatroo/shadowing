import { useEffect, useRef, useState } from 'react'
import { canRecord } from '../audio.ts'
import { DEFAULT_SETTINGS, MAX_TIMES, MODES, type Settings } from '../settings.ts'
import { VOICES } from '../voices.ts'
import { ConfirmDialog } from './ConfirmDialog.tsx'
import { Segmented } from './Segmented.tsx'
import { SettingsSection } from './SettingsSection.tsx'
import { CloseIcon, HomeIcon } from './icons.tsx'
import { ThemePicker } from './ThemePicker.tsx'
import { GoogleKeyField } from './GoogleKeyField.tsx'
import { FontSettings } from './FontSettings.tsx'
import { SpeedSlider } from './SpeedSlider.tsx'
import { ShortcutsSection } from './ShortcutsSection.tsx'
import { Stepper } from './Stepper.tsx'
import { Switch } from './Switch.tsx'

interface Props {
  settings: Settings
  onChange: (change: Partial<Settings>) => void
  onClose: () => void
}

export function SettingsDrawer({ settings, onChange, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const resetRef = useRef<HTMLButtonElement>(null)
  const [confirming, setConfirming] = useState(false)
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const fold = (id: string, folded: boolean) =>
    onChange({ folded: folded ? [...settings.folded, id] : settings.folded.filter((f) => f !== id) })
  const section = (id: string, title: string, children: React.ReactNode) => (
    <SettingsSection id={id} title={title} folded={settings.folded.includes(id)} onToggle={fold}>
      {children}
    </SettingsSection>
  )

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="drawer" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="drawer-head">
          <h2 id="settings-title">Settings</h2>
          <button ref={closeRef} type="button" className="icon-button" aria-label="Close settings" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        {section('practice', 'Practice', (
          <>
            <Segmented className="is-wide" label="When to speak" options={MODES} value={settings.mode} onChange={(mode) => onChange({ mode })} />
            <Switch
              label="Record me and play it back"
              hint={canRecord() ? 'Stays on this device. Only the last take is kept.' : 'This browser cannot record.'}
              disabled={!canRecord()}
              checked={settings.record}
              onChange={(record) => onChange({ record })}
            />
            <Switch label="Show IPA" checked={settings.showIpa} onChange={(showIpa) => onChange({ showIpa })} />
            <Switch label="Move on to the next line" checked={settings.moveOn} onChange={(moveOn) => onChange({ moveOn })} />
            <Stepper label="Times per line" value={settings.times} range={{ min: 1, max: MAX_TIMES, step: 1 }} onChange={(times) => onChange({ times })} />
          </>
        ))}

        {section('speed', 'Speed', <SpeedSlider rate={settings.rate} onChange={(rate) => onChange({ rate })} />)}

        {section('voice', 'Voice', (
          <>
            <Segmented className="is-wide" label="Voice" options={VOICES} value={settings.voice} onChange={(voice) => onChange({ voice })} />
            <GoogleKeyField />
          </>
        ))}

        {section('theme', 'Theme', <ThemePicker value={settings.theme} onChange={(theme) => onChange({ theme })} />)}

        {section('fonts', 'Fonts', <FontSettings value={settings.fonts} onChange={(fonts) => onChange({ fonts })} />)}

        {section('shortcuts', 'Keyboard shortcuts', <ShortcutsSection value={settings.shortcuts} onChange={(shortcuts) => onChange({ shortcuts })} />)}

        <div className="drawer-foot">
          <button ref={resetRef} type="button" className="text-button danger-button" onClick={() => setConfirming(true)}>
            Reset all settings
          </button>
        </div>

        <a className="drawer-home" href="https://giatroo.github.io/">
          <HomeIcon />
          All projects
        </a>
      </div>
      {confirming && (
        <ConfirmDialog
          title="Reset all settings?"
          message="Practice, speed, voice, theme, fonts, shortcuts and your pinned sounds all go back to their defaults."
          confirmLabel="Reset everything"
          onConfirm={() => {
            onChange(DEFAULT_SETTINGS)
            setConfirming(false)
            closeRef.current?.focus()
          }}
          onCancel={() => {
            setConfirming(false)
            resetRef.current?.focus()
          }}
        />
      )}
    </>
  )
}
