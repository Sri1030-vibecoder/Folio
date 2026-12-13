# Folio — Offline-First Markdown Workspace

Folio is a zero-dependency, offline-capable **Markdown Notes & Personal Knowledge Workspace** built with **Vanilla HTML, CSS, and JavaScript** for both desktop and mobile devices.

## Features
- **Local-First & Offline**: Auto-saves to `localStorage` with Service Worker offline caching (`sw.js`) and PWA installability (`manifest.webmanifest`).
- **3 View Modes**: Switch between **Edit**, **Split**, and **Preview** (`Ctrl+E` / `⌘E`), plus adaptive mobile bottom bar and slide-over drawer.
- **Rich Markdown Engine**: Headings, bold/italic/strikethrough, fenced code blocks with one-click Copy, tables, blockquotes, `[!NOTE]` / `[!TIP]` / `[!WARNING]` callouts, interactive checklists, `#tags`, and `[[Wiki Links]]`.
- **Outline & Backlinks**: Jump to any heading or see which notes link to the current page.
- **Quick Switcher (`Ctrl+K` / `⌘K`)**: Instant search across notes and workspace commands.
- **Portable**: Import `.md` / `.txt` / `.json` backups and export individual notes as `.md`, standalone `.html`, PDF (via Print), or full workspace `.json`.

## Running the App

### Option 1: Local Server (Recommended for Desktop/Mobile PWA Install)
```powershell
node serve.mjs
```
Then open `http://127.0.0.1:4173` in Chrome/Edge (click the **Install** icon in the address bar or sidebar to install it as a standalone desktop/mobile app).

### Option 2: Direct Open
Double-click `index.html` to open it directly in any modern browser—all editing, Markdown rendering, wiki links, and import/export features work with zero server required.
