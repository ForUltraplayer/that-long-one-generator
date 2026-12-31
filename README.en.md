# That Long One Generator

Static web app that automatically detects the tone and theme of Korean text and converts it into Korean emoji-meme ("그 긴거" / emojipasta) styles with zero configuration ([Live Demo](https://forultraplayer.github.io/that-long-one-generator/) · [한국어](./README.md)).

## Automatic Styles

| Style | Target Density (per 10 Hangul syllables) | Detection Signals | Output Characteristics |
|---|---|---|---|
| Madness / Monologue | 4.6 | Default (dramatic monologues, everyday rants) | Intra-word insertions, puns, speaker anchors, connector bursts, silent-gap repair |
| Home-shopping / Promo | 3.0 | Prices, discounts, limited offers, kits, promo keywords | Spaced rhythm, `⚠️ ３９８００원 ⚠️` fullwidth warnings, `🚨 긴급 🚨`, opener/closer framing |
| Praise / Hype (`주접·호들갑`) | 3.6 | Fan praise terms (`최애`, `무대`, `레전드`, `언니`, `오빠`, `심장`) | Word-end placement, stacked 2–3 emoji bursts on intensifiers, `‼️‼️` endings |

## Key Features

| Area | Details |
|---|---|
| Zero-config UI | Paste Korean text for instant conversion with `다시 섞기` (reroll) and `복사` (copy); no sliders, presets, or toggles |
| 3-pass engine | Collects scored candidates, spends a syllable-based density budget, and repairs silent gaps (max gap `<= 7` syllables on standard dialogue) |
| Offline dictionary | Rebuilt `emojibase-data` Korean index (3,326 keywords, 89.0 KB, Emoji 16+ excluded) + 649 semantic pack entries + 157 puns + 44 one-syllable verb stems |
| Morphology & inner match | `es-hangul` suffix stripping with noun protection, inner-word compound matching (`회사원`, `건강진단`), and false-positive guards |
| Theme detection | 16 weighted themes (`detective`, `vampire`, `villain`, `gangster`, `worker`, `romance`, `obsession`, `fan`, `gamer`, `fantasy`, `royal`, `clown`, `cat`, `dog`, `foodie`, `rant`) plus fallback persona `🗿` |
| Seeded variation | Deterministic Mulberry32 PRNG output for identical seeds; fresh variations on `다시 섞기` |
| Custom rules | Highest-priority user `keyword -> emoji` overrides saved in `localStorage` |
| Optional AI mode | Off by default; sends `POST <baseUrl>/chat/completions` only when `AI 변환` is clicked, with Hangul check, 1 retry, offline fallback, and low-density repair |
| Theme and layout | Follows system color scheme with manual toggle, zero external fonts/CDNs, responsive down to 390px |

## Getting Started

1. Clone the repository and install dependencies.
2. Run the index generator, dev server, unit tests, or production build.

```bash
git clone https://github.com/ForUltraplayer/that-long-one-generator.git
cd that-long-one-generator
npm install
npm run prep:index
npm run dev
npm test
npm run build
npm run preview
```

## Scripts

| Command | Action |
|---|---|
| `npm run prep:index` | Rebuilds `src/data/koEmojiIndex.json` from `node_modules/emojibase-data/ko/data.json` |
| `npm run dev` | Starts the Vite dev server |
| `npm test` | Runs Vitest unit tests (`--maxWorkers=4`) |
| `npm run build` | Rebuilds the index, runs `tsc --noEmit`, and outputs static `dist/` with `base: './'` |
| `npm run preview` | Serves `dist/` locally for preview |

## Optional AI Endpoint

- The app runs offline with zero network requests unless you explicitly click `AI 변환`.
- If a local Ollama server fails due to CORS, start Ollama with `OLLAMA_ORIGINS=*`.
- Sends only few-shot examples matching the auto-detected style/theme, wrapping source text in `<원문>` tags.
- Splits inputs over 300 characters on sentence/newline boundaries.
- Endpoint URL, model name, and optional API key are stored only in browser `localStorage`.

| Preset | Default Base URL | Default Model |
|---|---|---|
| Ollama | `http://localhost:11434/v1` | `gemma3` |
| LM Studio | `http://localhost:1234/v1` | `local-model` |
| Custom | User-supplied | User-supplied |

## Deployment

- Live demo: `https://forultraplayer.github.io/that-long-one-generator/`
- `.github/workflows/deploy-pages.yml` automatically builds and deploys to GitHub Pages on pushes to `main` or manual `workflow_dispatch`.
- `vite.config.ts` uses `base: './'`, so `dist/` can be deployed directly to any static host or subpath.

## Attributions

| Package | License | Role |
|---|---|---|
| `emojibase-data` | MIT (derived from Unicode data) | Offline Korean emoji keyword index source |
| `es-hangul` | MIT | Hangul jamo disassembly and batchim checks |
