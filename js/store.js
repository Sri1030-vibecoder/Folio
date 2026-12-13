/* ==========================================================================
   Folio — Local-First Workspace Store
   ========================================================================== */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'folio.workspace.v1';

  function createId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return global.crypto.randomUUID();
    }
    return 'note-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function getSeedNotes() {
    const now = Date.now();
    return [
      {
        id: 'welcome-folio',
        title: 'Welcome to Folio',
        body: [
          '# Welcome to Folio',
          '',
          'Folio is a **fast, offline-first Markdown workspace** designed for desktop and mobile. Everything lives locally in your browser—zero accounts, zero latency.',
          '',
          '> [!TIP] Connect your ideas',
          '> Link notes together with `[[Note Title]]` syntax, like [[Markdown Cheatsheet]] or [[Project Roadmap]]. Organize effortlessly with inline `#tags`.',
          '',
          '## Quick Highlights',
          '- **Three View Modes**: Switch between *Edit*, *Split*, and *Preview* (`Ctrl+E`).',
          '- **Interactive Checklists**: Click tasks directly in Preview mode to toggle them.',
          '- **Quick Switcher**: Press `Ctrl+K` (or `⌘K`) to jump to any note or action.',
          '- **Portable**: Export any page as `.md`, standalone `.html`, PDF, or a full `.json` backup.',
          '',
          '## Try Checking Off Your First Steps',
          '- [x] Open Folio workspace',
          '- [ ] Explore [[Markdown Cheatsheet]]',
          '- [ ] Create your first personal note with `Ctrl+N`',
          '',
          '#welcome #guide'
        ].join('\n'),
        pinned: true,
        trashed: false,
        createdAt: now - 3600000 * 5,
        updatedAt: now - 60000 * 5
      },
      {
        id: 'markdown-cheatsheet',
        title: 'Markdown Cheatsheet',
        body: [
          '# Markdown Cheatsheet',
          '',
          'A quick reference for everything Folio renders cleanly.',
          '',
          '## Typography & Inline',
          'Write **bold**, *italic*, ~~strikethrough~~, and `inline code`, or tag topics with #markdown and #reference.',
          '',
          '## Callouts',
          '> [!NOTE]',
          '> Use `[!NOTE]`, `[!TIP]`, `[!WARNING]`, or `[!IMPORTANT]` inside blockquotes.',
          '',
          '## Code Blocks',
          '```javascript',
          'function greet(name) {',
          '  return `Hello, ${name}!`;',
          '}',
          '```',
          '',
          '## Tables',
          '| Shortcut | Action | Scope |',
          '| :--- | :--- | ---: |',
          '| Ctrl/⌘ + K | Quick Switcher | Global |',
          '| Ctrl/⌘ + N | New Note | Global |',
          '| Ctrl/⌘ + E | Cycle View Mode | Editor |',
          '| Ctrl/⌘ + B / I | Bold / Italic | Editor |',
          '',
          'Back to [[Welcome to Folio]].'
        ].join('\n'),
        pinned: false,
        trashed: false,
        createdAt: now - 3600000 * 4,
        updatedAt: now - 3600000 * 2
      },
      {
        id: 'project-roadmap',
        title: 'Project Roadmap',
        body: [
          '# Q4 Personal Workspace Roadmap',
          '',
          'Planning milestones and weekly priorities. #work #planning',
          '',
          '## Active Tasks',
          '- [x] Set up local-first notes vault',
          '- [ ] Draft system architecture overview',
          '- [ ] Review [[Reading Notes]] for key takeaways',
          '- [ ] Export weekly summary before Friday',
          '',
          '## Notes',
          'Keep scope small, ship daily, and review pinned items every Monday morning.'
        ].join('\n'),
        pinned: false,
        trashed: false,
        createdAt: now - 3600000 * 3,
        updatedAt: now - 3600000
      },
      {
        id: 'reading-notes',
        title: 'Reading Notes',
        body: [
          '# Reading Notes & Ideas',
          '',
          '> "Simplicity is about subtracting the obvious and adding the meaningful." — John Maeda',
          '',
          '## Key Takeaways',
          '1. Write notes in your own words rather than copying verbatim.',
          '2. Connect new ideas back to existing pages like [[Welcome to Folio]].',
          '3. Review `#ideas` once a week to spot recurring themes.',
          '',
          '#reading #ideas'
        ].join('\n'),
        pinned: false,
        trashed: false,
        createdAt: now - 3600000 * 2,
        updatedAt: now - 1800000
      }
    ];
  }

  function loadState() {
    const prefersDark = global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches;
    const defaultState = {
      notes: getSeedNotes(),
      activeId: 'welcome-folio',
      filter: 'all',
      selectedTag: null,
      theme: prefersDark ? 'dark' : 'light',
      viewMode: global.innerWidth <= 768 ? 'preview' : 'split',
      serifMode: false,
      sidebarCollapsed: false,
      outlineOpen: false
    };

    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.notes)) return defaultState;
      return {
        ...defaultState,
        ...parsed,
        notes: parsed.notes.length ? parsed.notes : defaultState.notes
      };
    } catch (_) {
      return defaultState;
    }
  }

  function saveState(state) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        notes: state.notes,
        activeId: state.activeId,
        filter: state.filter,
        selectedTag: state.selectedTag,
        theme: state.theme,
        viewMode: state.viewMode,
        serifMode: state.serifMode,
        sidebarCollapsed: state.sidebarCollapsed,
        outlineOpen: state.outlineOpen
      }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function getBacklinks(notes, targetNote) {
    if (!targetNote) return [];
    const targetTitle = (targetNote.title || '').trim().toLowerCase();
    if (!targetTitle) return [];
    return notes.filter((n) => {
      if (n.id === targetNote.id || n.trashed) return false;
      const links = global.FolioMarkdown.extractWikiLinks(n.body);
      return links.some((l) => l.toLowerCase() === targetTitle);
    });
  }

  function sanitizeFilename(name) {
    return (name || 'untitled-note')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled-note';
  }

  function downloadBlob(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportNoteMarkdown(note) {
    downloadBlob(`${sanitizeFilename(note.title)}.md`, note.body || '', 'text/markdown;charset=utf-8');
  }

  function exportNoteHtml(note, renderedHtml) {
    const title = global.FolioMarkdown.escapeHtml(note.title || 'Untitled');
    const doc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none';">
<title>${title}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; max-width: 74ch; margin: 48px auto; padding: 0 20px; line-height: 1.7; color: #0F172A; background: #FFFBEB; }
  h1, h2, h3 { line-height: 1.3; margin-top: 1.6em; }
  code { font-family: ui-monospace, Menlo, Consolas, monospace; background: #F3EFE0; padding: 2px 5px; border-radius: 4px; font-size: 0.9em; }
  pre { background: #F8F6EE; border: 1px solid #E7E2D1; border-radius: 8px; padding: 14px; overflow-x: auto; }
  pre code { background: none; padding: 0; }
  blockquote { border-left: 3px solid #D97706; margin: 1em 0; padding: 0.4em 1em; background: #FFF; }
  table { border-collapse: collapse; width: 100%; margin: 1em 0; }
  th, td { border: 1px solid #E7E2D1; padding: 8px 12px; text-align: left; }
  .align-left { text-align: left; }
  .align-center { text-align: center; }
  .align-right { text-align: right; }
  th { background: #F3EFE0; }
  .code-block-header { display: none; }
</style>
</head>
<body>
${renderedHtml}
</body>
</html>`;
    downloadBlob(`${sanitizeFilename(note.title)}.html`, doc, 'text/html;charset=utf-8');
  }

  function exportWorkspaceBackup(state) {
    const payload = JSON.stringify({
      app: 'Folio',
      version: 1,
      exportedAt: new Date().toISOString(),
      notes: state.notes
    }, null, 2);
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadBlob(`folio-backup-${dateStamp}.json`, payload, 'application/json;charset=utf-8');
  }

  global.FolioStore = {
    createId,
    loadState,
    saveState,
    getBacklinks,
    exportNoteMarkdown,
    exportNoteHtml,
    exportWorkspaceBackup
  };
})(window);
