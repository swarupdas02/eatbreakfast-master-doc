# EATBREAKFAST — Gig Master Document

A Next.js (App Router + TypeScript) broadsheet newspaper viewer and editor for EATBREAKFAST's January 1st gig — featuring an A4-paginated Set List, Lyrics mode, and an interactive editable Chords mode backed by plain JSON files.

## Deploy to Vercel (Recommended for Band Collaboration)

With Vercel + a repo-scoped `GITHUB_TOKEN`, bandmates like Aditya never touch GitHub:
- **Save** stores drafts safely in the browser (or on local disk during `npm run dev`).
- **Submit** silently creates **one clean commit** directly to `data/` on GitHub in the background.
- Reloading the Vercel site always reads the latest JSON straight from GitHub.

### Setup
1. Import `swarupdas02/eatbreakfast-master-doc` into [Vercel](https://vercel.com/new).
2. In GitHub, create a **Fine-grained Personal Access Token** with access **only** to `eatbreakfast-master-doc` and permission **Contents: Read and write**.
3. In Vercel **Project Settings → Environment Variables**, add:
   - `GITHUB_TOKEN` — your fine-grained token
   - `GITHUB_REPO` — `swarupdas02/eatbreakfast-master-doc` *(optional, default)*
   - `GITHUB_BRANCH` — `main` *(optional, default)*
   - `EDITOR_PIN` — optional simple band passcode required when clicking **Submit**
4. Deploy and share the Vercel URL!

## Static Mirror (GitHub Pages)

https://swarupdas02.github.io/eatbreakfast-master-doc/

> On GitHub Pages the site runs as a static export, so **Save** stores drafts in the browser only. Use the Vercel deployment for live **Submit** syncing.

## Data Structure

- `data/gig.json` — band name, title, date, venue, and notes
- `data/setlist.json` — acts, breaks, song order, and optional page breaks
- `data/lyrics/<song-id>.json` — individual song metadata, sections, lines, chords, and page breaks

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.
