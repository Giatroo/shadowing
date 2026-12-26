/** Lines said by Google's voices, asked for straight from the browser with the user's own key. */
import { SoundError, toSound, type Sound } from './audio.ts'
import { GOOGLE_VOICES, googleRequest, withoutRefused, type GoogleRequest } from './core/google.ts'

const URL = 'https://texttospeech.googleapis.com/v1/text:synthesize'

async function post(request: GoogleRequest, key: string): Promise<{ audio?: string; status: number; message: string }> {
  let response: Response
  try {
    response = await fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
      body: JSON.stringify(request),
    })
  } catch {
    throw new SoundError('Google’s voices can’t be reached. Check your connection.')
  }
  const body = (await response.json().catch(() => ({}))) as { audioContent?: string; error?: { message?: string } }
  return { audio: response.ok ? body.audioContent : undefined, status: response.status, message: body.error?.message ?? '' }
}

async function synthesise(request: GoogleRequest, key: string): Promise<Blob> {
  let result = await post(request, key)
  // A pronunciation Google can't take must not silence the line: let it read those words its own way.
  if (result.status === 400 && /custom pronunciation/i.test(result.message)) result = await post(withoutRefused(request, result.message), key)
  if (result.audio) return new Blob([Uint8Array.from(atob(result.audio), (c) => c.charCodeAt(0))], { type: 'audio/mpeg' })
  if (/api key/i.test(result.message) || result.status === 401 || result.status === 403) throw new SoundError('Google refused the key. Check that it’s right and allows this website.')
  if (result.status === 429) throw new SoundError('Google’s limit is reached for now. Try again later.')
  throw new SoundError('Google’s voice did not answer. Try again.')
}

// Audio already asked for, so practising a line again costs nothing.
const loaded = new Map<string, Promise<Sound>>()

export function loadGoogle(request: GoogleRequest, key: string): Promise<Sound> {
  const id = JSON.stringify(request)
  let sound = loaded.get(id)
  if (!sound) {
    sound = synthesise(request, key).then(toSound)
    sound.catch(() => loaded.delete(id))
    loaded.set(id, sound)
  }
  return sound
}

/** Ask Google for one word, to find out whether the key works. Throws a SoundError if not. */
export async function testGoogleKey(key: string): Promise<void> {
  await synthesise(googleRequest([{ kind: 'word', text: 'Hello', ipa: '' }], 'uk', GOOGLE_VOICES[0]), key)
}
