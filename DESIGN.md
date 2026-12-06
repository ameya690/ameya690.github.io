# The Cave — design

A personal site as a corner of the internet: a cave entrance at golden hour with a desktop of glassy
icons. Each icon opens a "chamber" (a section). Simple, readable content in the spirit of
patrickcollison.com, with a bit of atmosphere.

## Stack

- Astro (static output). Markdown for prose, YAML for lists. No CMS, analytics or live widgets.
- Hosting: not decided yet. Set `site` in `astro.config.mjs` once a domain exists (sitemap, canonical and Open Graph URLs use it).

## Landing (`/`)

- Background: `public/media/cave.webm` (AV1, ~3 MB) and `cave.mp4` (H.264 fallback). Both are 1080p re-encodes of
  `media-src/man cave-video.mp4`, with a 1 s crossfade so the 9 s loop is seamless. The poster frame is `src/assets/cave-poster.jpg`.
- Phones and `prefers-reduced-motion` get the still poster frame only.
- Icons: frosted-glass tiles with cave glyphs (`src/components/Glyph.astro`). Left: About, Work, Projects, Contact.
  Right: Bookshelf, Recommendations, Interests, Campfire.
- The small glass welcome panel sits center-left, leaving the cave mouth (about 70% / 55%) visible.
- Torch glow follows the cursor over the desktop only, and only on devices with a fine pointer.

## Loading screen

- Limestone background with the two-hands watercolor (`src/assets/hands.png`) and asciify-engine's `buttonLoading`
  "Loading..." glyph wave (`lazy: false`; ended with `destroy()`).
- Visible for at least 0.8 s and at most 1.5 s, until the video can play, then `out:wipe:right`.
- Plays once per browser session (`sessionStorage: cave:visited`). Without WebGL2, it shows plain text.

## Navigation

- Every chamber has a real URL (`/work`, `/projects/koe`, …). The icons stay put and only the panel changes. One panel at a time.
- Visitors leave a chamber with "go outside" (top left), the panel's ×, or Esc. A direct visit to a chamber URL opens with that panel already showing.
- Walking in: the entrance zooms 1.4× into the cave mouth (450 ms, while the page loads), then cuts to that chamber's own
  interior background, then the panel wipes in left→right (`transition-style` `in:wipe:right`, 520 ms).
- Walking out reverses it: the view cuts back to the entrance (still zoomed in), the entrance pulls back to 1×, and the welcome panel wipes in (`in:wipe:left`).
- Moving between chambers cuts from one interior to the next and plays the wipe. Phones and reduced motion skip the zoom.
- Interior art is found by file name (`src/components/Interior.astro`): `public/media/chambers/<slug>.webm|.mp4` for video
  and `src/assets/chambers/<slug>.jpg|png|webp` for a still (used on phones, under reduced motion, and as the video poster).
  Slugs: about, work, projects, contact, bookshelf, recommendations, interests, campfire. Project pages use `projects`.
  Without art, a torch-lit rock placeholder shows, plus a note in dev mode naming the file to add.
- Focus moves to the panel title on open and returns to the originating icon on close.

## Chambers

- Opaque pale limestone panel, 700 px wide and at most 80vh tall, scrolling inside. One faint glyph painting per chamber, with tally-mark `<hr>` dividers.
- Fonts: Newsreader for body text, Caveat Brush in ochre for titles, the system sans for labels.
- Data-backed chambers (Bookshelf, Recommendations, Campfire) and their icons stay hidden until their YAML file has entries.
- Campfire: shows a random entry per visit. The procedurally generated crackle (Web Audio, no audio file) is on by default at 30%,
  can be muted (remembered for the session), and fades out when leaving.

## Phones (< 768 px)

- The welcome panel sits above a 4-column icon grid. Chambers open as full-screen sheets with "go outside". No zoom and no torch glow.

## Where content lives

| What | File |
|---|---|
| About, Interests | `src/content/pages/*.md` |
| Projects (one per file, `/projects/<file-name>`) | `src/content/projects/*.md` |
| Jobs | `src/data/work.yaml` |
| Publications, talks, achievements | `src/data/highlights.yaml` |
| Books, recommendations, campfire | `src/data/{books,recs,campfire}.yaml` |
| Name, email, social links, chamber list | `src/data/site.ts` |
| Social preview image | `public/og.jpg` (regenerate: `node scripts/make-og.mjs`) |
