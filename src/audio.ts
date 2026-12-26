/**
 * Sound: loads recordings, plays them one at a time, and records the user.
 * Playing goes through one <audio> element, because phones only let an element
 * play on its own once a tap has started it.
 */

export interface Sound {
  url: string
  seconds: number
  /** Loudness over time, 0 to 1, one value per bar of the drawing */
  bars: number[]
}

export const BARS = 56

/** The loudest sample in each of `count` equal stretches, scaled so that the loudest stretch is 1. */
export function toBars(samples: Float32Array, count = BARS): number[] {
  const size = samples.length / count
  const bars = Array.from({ length: count }, (_, i) => {
    let peak = 0
    for (let j = Math.floor(i * size); j < Math.floor((i + 1) * size); j++) peak = Math.max(peak, Math.abs(samples[j]))
    return peak
  })
  const top = Math.max(...bars)
  return top > 0 ? bars.map((b) => b / top) : bars
}

/** Why a sound could not be had, in words for the user. */
export class SoundError extends Error {}

export async function toSound(blob: Blob): Promise<Sound> {
  // An offline context decodes without a tap, which a normal one may wait for.
  const decoded = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer())
  return { url: URL.createObjectURL(blob), seconds: decoded.duration, bars: toBars(decoded.getChannelData(0)) }
}

const loaded = new Map<string, Promise<Sound>>()

export function loadRecording(voice: string, clip: string): Promise<Sound> {
  const path = `${import.meta.env.BASE_URL}audio/${voice}/${clip}.mp3`
  let sound = loaded.get(path)
  if (!sound) {
    sound = fetch(path).then((response) => {
      if (!response.ok) throw new Error(`${path}: ${response.status}`)
      return response.blob()
    }).then(toSound)
    // A failed download must not stick: the next try fetches again.
    sound.catch(() => loaded.delete(path))
    loaded.set(path, sound)
  }
  return sound
}

let element: HTMLAudioElement | undefined

// A twentieth of a second of silence.
const SILENCE = `data:audio/wav;base64,${btoa('RIFF\xb4\x01\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0\x40\x1f\0\0\x40\x1f\0\0\x01\0\x08\0data\x90\x01\0\0' + '\x80'.repeat(400))}`

/** Call during a tap, when the sound to play is still to come: the element may then play it later. */
export function unlockSound(): void {
  const audio = (element ??= new Audio())
  audio.src = SILENCE
  audio.play().catch(() => {})
}

export function setPlaybackRate(rate: number): void {
  if (!element) return
  element.defaultPlaybackRate = rate
  element.playbackRate = rate
}

/** Plays a sound to its end. Rejects with the signal's reason when stopped. */
export function play(sound: Sound, rate: number, signal: AbortSignal, onTime: (seconds: number) => void = () => {}): Promise<void> {
  const audio = (element ??= new Audio())
  signal.throwIfAborted()
  return new Promise<void>((resolve, reject) => {
    let frame = 0
    const settle = (finish: () => void) => {
      cancelAnimationFrame(frame)
      signal.removeEventListener('abort', onAbort)
      audio.onended = null
      audio.onerror = null
      finish()
    }
    const onAbort = () => {
      audio.pause()
      settle(() => reject(signal.reason))
    }
    const tick = () => {
      onTime(audio.currentTime)
      frame = requestAnimationFrame(tick)
    }
    signal.addEventListener('abort', onAbort)
    audio.onended = () => settle(resolve)
    audio.onerror = () => settle(() => reject(new Error('The sound could not be played')))
    audio.src = sound.url
    audio.preservesPitch = true
    setPlaybackRate(rate)
    audio.play().then(tick, (error: unknown) => {
      if (!signal.aborted) settle(() => reject(error))
    })
  })
}

/** Waits `seconds`, reporting the time passed. Rejects with the signal's reason when stopped. */
export function wait(seconds: number, signal: AbortSignal, onTime: (seconds: number) => void = () => {}): Promise<void> {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const start = performance.now()
    const timer = setInterval(() => {
      const passed = (performance.now() - start) / 1000
      onTime(Math.min(passed, seconds))
      if (passed >= seconds) finish(resolve)
    }, 40)
    const onAbort = () => finish(() => reject(signal.reason))
    const finish = (then: () => void) => {
      clearInterval(timer)
      signal.removeEventListener('abort', onAbort)
      then()
    }
    signal.addEventListener('abort', onAbort)
  })
}

export const canRecord = (): boolean => typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)

/** Opens the microphone. `overVoice` keeps the voice from the speakers out of the take. */
export const openMicrophone = (overVoice: boolean): Promise<MediaStream> =>
  navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: overVoice, noiseSuppression: false } })

export const closeMicrophone = (stream: MediaStream | null): void => stream?.getTracks().forEach((track) => track.stop())

/** Records for as long as `during` runs. The take lives in this page's memory only. */
export async function record(stream: MediaStream, during: () => Promise<void>): Promise<Sound> {
  const recorder = new MediaRecorder(stream)
  const parts: Blob[] = []
  recorder.ondataavailable = (e) => parts.push(e.data)
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve()
  })
  recorder.start()
  try {
    await during()
  } finally {
    if (recorder.state !== 'inactive') recorder.stop()
  }
  await stopped
  return toSound(new Blob(parts, { type: recorder.mimeType }))
}
