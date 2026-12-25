/** Writes voice/lines.json, the list of recordings that voice/record.py makes. */
import { writeFileSync } from 'node:fs'
import { recordings } from '../src/content/lines.ts'

const lines = recordings()
writeFileSync(new URL('../voice/lines.json', import.meta.url), `${JSON.stringify(lines, null, 1)}\n`)
console.log(`${lines.length} recordings`)
