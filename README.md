# Toolbox UI

A collection of mostly in-browser tools.

## PDF Tools

When a PDF is uploaded, the pages appear as thumbnails in a grid. Each thumbnail has a checkbox to select it for processing.

* Extract text from a PDF using OCR
* Save selected pages of a PDF
* Split a PDF into multiple PDFs
* Merge multiple PDFs into one PDF
* Compress a PDF

## Video Tools

* Video recorder, including screen recording.
  * Video Settings should include  resolution - SD, HF, or ultra HD
  * have a 5 second countdown before recording starts
  * Video layout for screen recording should include options for picture in picture, or tiled, with the camera feed being overlayed on the screen recording.
* Video editor - using ffmpeg in the browser, allows to trim

## Audio Tools

* Audio recorder
  * Audio recorder should record from microphone, or capture system audio
  * have a 5 second countdown before recording starts

* Audio editor - trim, removing dead air. combine two tracks.
* Audit format - convert between different audio formats.

## Wordcloud Tools

* Wordcloud generator - should support Japanese and English, and do word segmentation for Japanese. Should also have stopword lists for english and Japanese.






## Astro Info

Created with Astro Starter Kit: Minimal

```sh
npm create astro@latest -- --template minimal
```

### Project Structure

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

### Commands

All commands are run from the root of the project, from a terminal:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run build`           | Build your production site to `./dist/`          |
| `npm run preview`         | Preview your build locally, before deploying     |
| `npm run astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Get help using the Astro CLI                     |

