# That Long One Generator

100% offline, client-side static web app with zero network requests that automatically detects the tone and theme of Korean text and converts it into Korean emoji-meme ("그 긴거" / emojipasta) styles with zero configuration ([Live Demo](https://forultraplayer.github.io/that-long-one-generator/) · [한국어](./README.md)).

## Automatic Styles

| Style | Target Density (per 10 Hangul syllables) | Detection Signals | Output Characteristics |
|---|---|---|---|
| Madness / Monologue | 4.6 | Default (dramatic monologues, everyday rants) | Intra-word insertions, puns, speaker anchors, connector bursts, silent-gap repair |
| Home-shopping / Promo | 3.0 | 4+ points from promo keywords and prices: 2 per exclusive keyword (limited offer, kit), 1 per secondary keyword (sale, event), 2.5 per price or discount (max 5); never without a promo keyword | Spaced rhythm, `⚠️ ３９８００원 ⚠️` fullwidth warnings, `🚨 긴급 🚨`, opener/closer framing |
| Praise / Hype (`주접·호들갑`) | 3.6 | Fan praise terms (`최애`, `무대`, `레전드`, `언니`, `오빠`, `심장`) | Word-end placement, stacked 2–3 emoji bursts on intensifiers, `‼️‼️` endings |

## Key Features

| Area | Details |
|---|---|
| Zero-config UI | Paste Korean text for instant conversion with `다시 섞기` (reroll) and `복사` (copy); no sliders, presets, or toggles |
| Internal genre detection | Spec listing, patch notes, manifesto, apology, and breaking news (no extra UI options). Spec listings need 2+ stat terms, 3+ stat figures, and 2+ separators; the others need 2+ distinct cues that reach a per-genre weight, and breaking news also needs a breaking, exclusive, or reporting phrase |
| Document rhythm | Pacing: from 60 non-space characters (runs of 3+ identical characters count as 2), the density budget is 80% in the opening, 100% in the middle, and 130% in the climax.<br>Any length: consecutive questions escalate `❓` to `❓❓` to `❓❓❓`, scaled down as a group in short texts.<br>Any length: recurring keywords reuse their first emoji about 70% of the time. |
| 3-pass engine | Collects scored candidates, spends a syllable-based density budget, and repairs silent gaps (target maximum 7-syllable gap) |
| Offline dictionary | Rebuilt `emojibase-data` Korean index (3,314 keywords, 88.7 KB, Emoji 16+ excluded) + 780 semantic pack entries + 4 genre dictionaries with 67 entries (the game one is shared by spec, patch, and gamer texts) + 107 puns + 44 one-syllable verb stems |
| Morphology & inner match | `es-hangul` suffix stripping with noun protection, inner-word compound matching (`회사원`, `건강진단`), and false-positive guards |
| Theme detection | 16 weighted themes (`detective`, `vampire`, `villain`, `gangster`, `worker`, `romance`, `obsession`, `fan`, `gamer`, `fantasy`, `royal`, `clown`, `cat`, `dog`, `foodie`, `rant`) plus fallback persona `🗿` |
| Seeded variation | Deterministic Mulberry32 PRNG output for identical seeds; fresh variations on `다시 섞기` |
| Custom rules | Highest-priority user `keyword -> emoji` overrides saved in `localStorage` |
| 100% offline | Runs entirely client-side in the browser with zero network requests or external servers |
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

## Deployment

- Live demo: `https://forultraplayer.github.io/that-long-one-generator/`
- `.github/workflows/deploy-pages.yml` automatically builds and deploys to GitHub Pages on pushes to `main` or manual `workflow_dispatch`.
- `vite.config.ts` uses `base: './'`, so `dist/` can be deployed directly to any static host or subpath.

## License & Attributions

- Project license: [MIT License](LICENSE)
- Full third-party notices and license texts: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

| Component | License | Role |
|---|---|---|
| `emojibase-data` | MIT (derived from Unicode data) | Offline Korean emoji keyword index source |
| `es-hangul` | MIT | Hangul jamo disassembly and batchim checks |
| Unicode Emoji & CLDR Data | Unicode License v3 | Upstream Korean emoji annotations compiled by `emojibase-data` |
