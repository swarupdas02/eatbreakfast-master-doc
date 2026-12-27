# EATBREAKFAST — Gig Master Document

A Next.js (App Router + TypeScript) broadsheet newspaper viewer and editor for EATBREAKFAST's January 1st gig — featuring an A4-paginated Set List, Lyrics mode, and an interactive editable Chords mode backed by plain JSON files.

## Live Site (GitHub Pages)

https://swarupdas02.github.io/eatbreakfast-master-doc/

> Note: On GitHub Pages the site runs as a static export, so chord/line/page-break edits work in-memory in the browser. To persist edits directly to the JSON files, run the app locally (`npm run dev`).

## Data Structure

- `data/gig.json` — band name, title, date, venue, and notes
- `data/setlist.json` — acts, breaks, song order, and optional page breaks
- `data/lyrics/<song-id>.json` — individual song metadata, sections, lines, chords, and page breaks

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Changes made in the UI (chords, blank lines, and `↳ Next Page` / `↑ Pull Back` breaks) save automatically to `data/`.
