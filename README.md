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

# Astro Starter Kit: Minimal

```sh
bun create astro@latest -- --template minimal
```

> 🧑‍🚀 **Seasoned astronaut?** Delete this file. Have fun!

## 🚀 Project Structure

Inside of your Astro project, you'll see the following folders and files:

```text
/
├── public/
├── src/
│   └── pages/
│       └── index.astro
└── package.json
```

Astro looks for `.astro` or `.md` files in the `src/pages/` directory. Each page is exposed as a route based on its file name.

There's nothing special about `src/components/`, but that's where we like to put any Astro/React/Vue/Svelte/Preact components.

Any static assets, like images, can be placed in the `public/` directory.

## 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `bun install`             | Installs dependencies                            |
| `bun dev`             | Starts local dev server at `localhost:4321`      |
| `bun build`           | Build your production site to `./dist/`          |
| `bun preview`         | Preview your build locally, before deploying     |
| `bun astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `bun astro -- --help` | Get help using the Astro CLI                     |

## 👀 Want to learn more?

Feel free to check [our documentation](https://docs.astro.build) or jump into our [Discord server](https://astro.build/chat).
