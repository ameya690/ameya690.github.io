# The Cave: design

A simple, direct portfolio in the spirit of shreygups.com: a text column on the left, a looping cave
illustration on a 40px grid to its right, and panels that form out of flipping grid cells.

## Stack

- Astro, static output. Markdown for prose, YAML for lists. No framework on the client: two small scripts.
- Hosting: GitHub Pages at https://ameya690.github.io, built by `.github/workflows/pages.yml` on every push to `main` of `ameya690/ameya690.github.io`. The 2022 Jekyll site that used to live there is kept on its `jekyll-2022` branch.

## Layout (desktop, ≥ 900px)

- The page never scrolls. Everything snaps to a centred 40px grid with a one-cell dark frame.
  `CELL` in `src/scripts/grid.ts` and the inline script in `src/layouts/Cave.astro` must agree.
- **Column** (8 cells): name, one-line bio, section links, and GitHub / LinkedIn / X / Email pinned to the bottom.
- **Cave**: the rest of the frame. A real `<video>` plays underneath a transparent canvas (`src/scripts/field.ts`) that
  draws faint grid lines (stronger near the cursor), panel cells, and cells mid-flip.
- **Welcome plaque**: "Hello, traveller. Welcome to my corner of the internet. Brush your hand across the flowers and stay a while." at the bottom-left of the cave; plain text, not a link.
  It fades out while a panel is open.

## Hero: tiles or cave

- `site.hero` in `src/data/site.ts` picks what fills the hero area; `?hero=seasons|landscape|thread|tiles|cave` overrides it for the tab.
  Interactive heroes implement `Surface` (`src/scripts/surface.ts`), so the flip engine can turn any of them into a panel.
- **seasons** (`src/scripts/seasons.ts`, Seasons from the flower-bed experiments, made denser): a grove of small
  trees on a jittered 19px grid, 75% planted (the original was 26px, half empty), with fuller two-blob canopies. Trees grow where
  the cursor passes and stay; the cursor's position across the hero sets the season of the trees under it, and each
  tree keeps the season it had when the cursor left. Spring blossom with drifting petals, summer green with fireflies,
  autumn colour with falling leaves, winter bare branches with snow. Double-click clears.
  Trees turn towards the cursor's season fastest at its centre, so sweeps leave gradients, not discs. All trees live
  on an 80px-chunked still layer; a chunk is redrawn whole (back to front) the frame a tree in it changes.
  Phones use a sparser grove (21px grid, 70%, smaller trees) and grow it in a wave, spring left to winter right.
  **Sound** (`src/scripts/sound.ts`, all synthesised with Web Audio, no files): on by default (browsers need a click or key
  press first, so it starts at the first one, and the toggle reads off until then); the toggle, a single ♪ in the column above
  the links (orange when on), turns it off, and that choice is remembered. A bed per
  season crossfades with the cursor (spring music box and breeze, summer drone and crickets, autumn pad, winter wind and
  glass bells; the grove's mix when the cursor is elsewhere); each tree that finishes growing plays a note from its
  season's scale, pitched by height (off with reduced motion); fireflies ping and snow chimes in proportion to the
  grove. Everything is in C major / A minor. Ducked while a panel is open, suspended in hidden tabs.
  Panel transitions: a riffle of card ticks (one per column that flips) panned along with the wave (a switch is two
  riffles: roll back, then open); no tones. They skip
  the duck. (Reduced motion: silent, as the flip is a crossfade.)
- **thread** (`src/scripts/thread.ts`, Threadwave from the flower-bed embroidery experiments): a curling sea of satin
  threads and french knots on cream paper, sewn onto a persistent fabric canvas wherever the cursor lingers. Stitches
  stay; double-click unpicks. The curls scale with the hero's height (the original was tuned for 240px); the threads don't.
  Phones sew the whole piece in a diagonal wave on load.
- **landscape** (same engine, scene `landscape` in `src/scripts/thread.ts`): Stitched landscape, layered ridges, a pale
  river and two wind-bent trees with knot blossoms. Hills and trees stretch with the hero; threads stay thread-sized.
  Each spot sews background first, so trees and blossoms appear where the cursor lingers.
- **tiles** (`src/scripts/tiles.ts`, ported from the flower-bed hover experiments): each 40px cell is a dot that lays
  itself as a Moroccan encaustic tile when the cursor comes near (flip in, frame drawn round, motif spins in), and fades
  back when it leaves. Click keeps tiles, double-click clears. Cells under a panel don't react. Finished tiles are baked
  to small bitmaps so hundreds stay cheap. Opening a panel flips the tiles themselves over.
  Phones: a 16:9 bed lays every tile in a diagonal wave on load; tap to lay, double-tap to clear.
- **cave**: the looping video described below.

## Panels

- **Level 2** (`/about`, `/work`, `/projects`, `/writing`): `--l2` cells wide (12 at 1440px), against the right edge.
- **Level 3** (`/work/<id>`, `/projects/<slug>`): grows left to meet the column. Case-study layout: facts and stack on the left, write-up on the right.
- **Flip**: each cell is a card (front: its slice of the video; back: panel colour) turning about its vertical axis.
  Opening is a wave from right to left (~700ms total, 250ms per cell); closing plays it backwards.
  Going deeper or back up flips only the cells that join or leave. Switching sections or sibling pages first rolls the
  current panel back quickly (left to right, ~350ms), then the new one flips open as usual.
  Panel text fades in just behind the wave.
- **Peek**: while nothing is open, hovering a column link turns the two rightmost cave columns 15°.
- `prefers-reduced-motion`: the flip becomes a 200ms crossfade, and the video stays on its poster frame (as it also does with Save-Data).

## Navigation

- Every page is real static HTML with its panel in the final state, so deep links and no-JS work.
  `src/scripts/engine.ts` intercepts internal links, fetches the target page, lifts out its `#panel`, and animates.
- Back/forward, Esc (up one level), the panel's ×, and clicking the open section's link (closes it) all work.
- Components rendered inside panels must not use scoped `<style>` blocks: a panel can be fetched into a page that never
  loaded that component's CSS. Put styles in `src/styles/global.css`.

## Phones (< 900px)

- Stacked: the cave (16:9) with the welcome plaque over its bottom edge, then the column.
- Panels open as full-screen sheets that turn in from the right edge (420ms); × closes.

## Video

- Source: `media-src/cave-gemini.mp4` (1280×720, 20s; git-ignored). Output: `public/media/cave.mp4`, H.264, no audio, ~1.7 MB.
  It's a 19s loop with a 1s crossfade at the seam. Rebuild:
  ```sh
  F="[0:v]trim=1:20,setpts=PTS-STARTPTS,fps=24,format=yuv420p[a];[0:v]trim=0:1,setpts=PTS-STARTPTS,fps=24,format=yuv420p[b];[a][b]xfade=transition=fade:duration=1:offset=18,format=yuv420p[v]"
  ffmpeg -i media-src/cave-gemini.mp4 -filter_complex "$F" -map "[v]" -an -c:v libx264 -crf 31 -preset veryslow -tune grain -movflags +faststart public/media/cave.mp4
  ffmpeg -ss 1 -i media-src/cave-gemini.mp4 -frames:v 1 -q:v 3 src/assets/cave-poster.jpg
  ```

## Palette and type

- Sampled from the video: background `#0f0d0b`, surface `#16130f`, column card `#120b05` (a very dark brown), limestone text `#f1e6d2`, sun accent `#e39a4f`, ochre `#c46a2e`.
- Newsreader for the name and headings; Inter for everything else.

## Where content lives

| What | File |
|---|---|
| About | `src/content/pages/about.md` (achievements from `highlights.yaml` are appended) |
| Work case studies (`/work/<file-name>`) | `src/content/work/*.md` |
| Projects (`/projects/<file-name>`; `hidden: true` leaves one out) | `src/content/projects/*.md` |
| Publications, talks, achievements | `src/data/highlights.yaml` |
| Books (the Bookshelf section appears once this has entries) | `src/data/books.yaml` |
| Name, bio, welcome line, links, section list | `src/data/site.ts` |
| Social preview image | `public/og.jpg` (regenerate: `node scripts/make-og.mjs`) |

Recommendations, Interests and Campfire content (`recs.yaml`, `interests.md`, `campfire.yaml`) is kept for a later version but not routed.
