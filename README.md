# Toolbox UI

A collection of mostly in-browser tools for use in a corporate environment.

## PDF Tools

When a PDF is uploaded, the pages appear as thumbnails in a grid. Each thumbnail has a checkbox to select it for processing.

* pdf/ocr - Extract text from a PDF using OCR
* pdf/save-pages - Save selected pages of a PDF
* pdf/split - Split a PDF into multiple PDFs
* pdf/merge - Merge multiple PDFs into one PDF
* pdf/compress - Compress a PDF

## Video Tools

Video tools should support MP4 and WEBM.

* video/record - Video recorder, including screen recording.
  * Video Settings should include  resolution - SD, HF, or ultra HD
  * have a 5 second countdown before recording starts
  * Video layout for screen recording should include options for picture in picture, or tiled, with the camera feed being overlayed on the screen recording.

* video/edit - Video editor - completely in-browser video editing.

* video/extract audio - Extract audio from a video file. Save as MP3, WAV, AAC.

* video/converter - convert between mkv, mp4, and webm.

## Audio Tools

Audio tools should support: MP3, FLAC, Opus, Vorbis, PCM (WAV), and AAC.
When displaying audio, it should use a canvas that displays the waveform.

* audio/record - Audio recorder
  * Audio recorder should record from microphone, or capture system audio
  * have a 5 second countdown before recording starts

* audio/edit - Audio editor - trim, removing dead air. combine two tracks.
* audio/convert - convert between different audio formats.

## Wordcloud Tools

* wordcloud/ - Wordcloud generator - should support Japanese and English, and do word segmentation for Japanese. Should also have stopword lists for english and Japanese.

# Non-functional Requirements

* Use Astro
  * Minimize external JavaScript/TypeScript package dependencies as much as possible.
    * Will make an exception for self-contained dependencies that provide real value, like tesseract OCR or GSAP.
  * Most of the toolbox tool code should be implemented in components, and then included in very lightweight pages.
  * Prioritize the creation and maintenance of a test suite, so that changes can be verified and regressions prevented.
  * Use Typescript.
  * Output should be able to run in-browser, with no server backend.

* Fully localized in both Japanese and English. Show Japanese based on the Accept-Language header. Defaults to English otherwise.

* Beautiful, attractive UI that is minimal and tasteful.
  * Support both light and dark themes.
  * Keep the design corporate but casual.
  * Use animations judiciously to make the interactions feel good.
  * Make the name and icon for the site to be easily whitelabeled via configuration at build time.

----

# Development

Requires [Bun](https://bun.sh) and Node 22+.

| Command              | Action                                                      |
| :------------------- | :---------------------------------------------------------- |
| `bun install`        | Install dependencies                                        |
| `bun dev`            | Dev server at `localhost:4321`                              |
| `bun run build`      | Static build to `./dist/` (no server needed, works offline) |
| `bun run preview`    | Serve the built site locally                                |
| `bun run test`       | Unit and component tests (Vitest + Astro Container API)     |
| `bun run test:e2e`   | End-to-end tests (Playwright, builds the site first)        |
| `bun run check`      | Type-check `.astro` and `.ts` files                         |

If Playwright's own browser download isn't available (for example on an intranet), point the
E2E tests at an installed Chromium with `PW_CHROMIUM_PATH=/path/to/chromium bun run test:e2e`.

## White-labelling

Set these when building:

| Variable             | Default        | Purpose                                         |
| :------------------- | :------------- | :---------------------------------------------- |
| `PUBLIC_SITE_NAME`   | `tig-toolbox`  | Product name in titles and UI                   |
| `PUBLIC_SITE_MARK`   | `tig`          | Text inside the square logo mark                |
| `PUBLIC_SITE_LOGO`   | (none)         | Image under `public/` that replaces the mark    |
| `PUBLIC_SITE_ACCENT` | `#C8102E`      | Brand accent colour                             |
| `SITE_BASE`          | `/`            | Base path when hosted under a sub-directory     |

## Layout

```text
src/
├── config/site.ts         White-label settings
├── data/*.json            Tool families and tools (content collections)
├── i18n/                  English and Japanese strings, locale helpers
├── layouts/AppShell.astro Icon rail + sliding tool drawer + main area
├── components/            UI components (shell, tool header, tool UIs)
├── lib/                   Shared logic (catalogue, shell behaviour)
├── tools/<family>/        Per-tool logic, kept framework-free and unit-tested
└── pages/                 Thin routes: /, /[lang]/, /[lang]/[family]/[tool]/
tests/
├── unit/                  Pure logic tests
├── components/            Astro component rendering tests
└── e2e/                   Playwright browser tests
```

Adding a tool: add an entry to `src/data/tools.json`, build its UI in
`src/components/tools/<family>/` and logic in `src/tools/<family>/`, then register it in
`src/components/ToolView.astro`. Until it is registered the page shows "coming soon".

Language: `/` picks `/ja/` for Japanese browsers and `/en/` otherwise (static hosting can't read
the `Accept-Language` header, so the browser's language list is used). A manual switch is remembered.
