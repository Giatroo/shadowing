# /ˈʃædəʊɪŋ/

A quiet website to practise British pronunciation: pick a sound, hear a line,
say it, and compare. Everything runs in the browser, with no server and no
accounts. Live at <https://giatroo.github.io/shadowing/>.

- 31 themes in five groups; 15 are ready, the rest show as "Soon".
- Words, phrases, sentences and tongue twisters, each with its IPA and the
  letters and symbols to notice in colour.
- Repeat after the voice or speak along with it, at 0.5× to 1.25×.
- "Which word?": hear one word of a pair and pick it.
- "Dictation": hear a line without seeing it, type it, then see which words you
  missed and the IPA. Words that sound the same ("night", "knight") both count.
- Optional recording, off by default. The take is played right after the voice.
  It stays in the page's memory and is gone when you move on.
- Your own text: paste any English, see its IPA and practise it line by line.
  Needs your own Google key, because Google records each line as you go.
- Settings, colour themes, fonts and keyboard shortcuts as in
  [To Phonetics](https://github.com/Giatroo/to-phonetics).

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies (Node 22 or later) |
| `npm run dev` | Start the dev server |
| `npm test` | Unit tests, including checks on the content and its recordings |
| `npm run test:e2e` | Browser tests with Playwright and axe (set `CHROME_PATH` to use an installed Chrome) |
| `npm run build` | Type check and build the static site into `dist/` |

## Adding or changing content

All text is in [`src/content/themes.ts`](src/content/themes.ts). A theme with
sentences is ready; one without shows as "Soon". Every line needs a recording,
so afterwards follow [`voice/README.md`](voice/README.md). `npm test` says
which recordings are missing.

IPA is in the traditional (Gimson) British notation: /e/, /eə/, /r/, /əʊ/.

## Voices

The recordings in `public/audio` were made once with Google Cloud Text-to-Speech,
voices Erinome and Algenib (Chirp 3 HD), from the IPA on the page.

## Your own text

`src/core` is copied unchanged from
[To Phonetics](https://github.com/Giatroo/to-phonetics), which turns text into
IPA; make changes there first and copy them over. The dictionary is loaded from
the live To Phonetics site, so corrections there count here at once. Words it
lacks are guessed by eSpeak NG, in the browser.

The Google key is saved in the browser only, in the same place as the one for
To Phonetics: both sites share an address, so saving or removing it in one does
the same in the other.

## Licence

GPL-3.0-or-later. See [LICENSE](LICENSE).
