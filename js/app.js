/* ==========================================================================
   Folio — Application Controller
   ========================================================================== */

(function () {
  'use strict';

  const Store = window.FolioStore;
  const MD = window.FolioMarkdown;

  let state = Store.loadState();
  let searchQuery = '';
  let saveTimer = null;
  let deferredInstallPrompt = null;
  let paletteItems = [];
  let paletteIndex = 0;

  // Elements
  const appShell = document.getElementById('appShell');
  const mobileBackdrop = document.getElementById('mobileBackdrop');
  const themeColorMeta = document.getElementById('themeColorMeta');

  const sidebarSearch = document.getElementById('sidebarSearch');
  const filterBtns = document.querySelectorAll('.filter-btn[data-filter]');
  const countAll = document.getElementById('countAll');
  const countPinned = document.getElementById('countPinned');
  const countTrash = document.getElementById('countTrash');
  const tagCloud = document.getElementById('tagCloud');
  const clearTagBtn = document.getElementById('clearTagBtn');
  const notesListHeading = document.getElementById('notesListHeading');
  const noteList = document.getElementById('noteList');

  const newNoteBtn = document.getElementById('newNoteBtn');
  const emptyNewNoteBtn = document.getElementById('emptyNewNoteBtn');
  const importFileBtn = document.getElementById('importFileBtn');
  const importFileInput = document.getElementById('importFileInput');
  const installPwaBtn = document.getElementById('installPwaBtn');
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const themeIconSun = document.getElementById('themeIconSun');
  const themeIconMoon = document.getElementById('themeIconMoon');

  const toggleSidebarBtn = document.getElementById('toggleSidebarBtn');
  const saveBadge = document.getElementById('saveBadge');
  const saveText = document.getElementById('saveText');
  const modeBtns = document.querySelectorAll('.segmented button[data-mode]');
  const pinNoteBtn = document.getElementById('pinNoteBtn');
  const toggleOutlineBtn = document.getElementById('toggleOutlineBtn');
  const closeOutlineBtn = document.getElementById('closeOutlineBtn');
  const outlineBody = document.getElementById('outlineBody');

  const moreMenuBtn = document.getElementById('moreMenuBtn');
  const moreMenu = document.getElementById('moreMenu');
  const toggleFontBtn = document.getElementById('toggleFontBtn');
  const duplicateNoteBtn = document.getElementById('duplicateNoteBtn');
  const exportMdBtn = document.getElementById('exportMdBtn');
  const exportHtmlBtn = document.getElementById('exportHtmlBtn');
  const exportBackupBtn = document.getElementById('exportBackupBtn');
  const printNoteBtn = document.getElementById('printNoteBtn');
  const trashNoteBtn = document.getElementById('trashNoteBtn');

  const trashBanner = document.getElementById('trashBanner');
  const restoreNoteBtn = document.getElementById('restoreNoteBtn');
  const deleteForeverBtn = document.getElementById('deleteForeverBtn');

  const formatToolbar = document.getElementById('formatToolbar');
  const noteWorkspace = document.getElementById('noteWorkspace');
  const emptyWorkspace = document.getElementById('emptyWorkspace');
  const noteTitleInput = document.getElementById('noteTitleInput');
  const noteUpdatedLabel = document.getElementById('noteUpdatedLabel');
  const noteStatsLabel = document.getElementById('noteStatsLabel');
  const editorStage = document.getElementById('editorStage');
  const noteBodyInput = document.getElementById('noteBodyInput');
  const previewPane = document.getElementById('previewPane');
  const markdownPreview = document.getElementById('markdownPreview');
  const statusCounts = document.getElementById('statusCounts');

  const mobileNotesBtn = document.getElementById('mobileNotesBtn');
  const mobileModeBtn = document.getElementById('mobileModeBtn');
  const mobileModeLabel = document.getElementById('mobileModeLabel');
  const mobileNewBtn = document.getElementById('mobileNewBtn');
  const mobileSearchBtn = document.getElementById('mobileSearchBtn');

  const openPaletteBtn = document.getElementById('openPaletteBtn');
  const paletteModal = document.getElementById('paletteModal');
  const paletteInput = document.getElementById('paletteInput');
  const paletteResults = document.getElementById('paletteResults');
  const closePaletteBtn = document.getElementById('closePaletteBtn');
  const toastContainer = document.getElementById('toastContainer');

  // ---------- Helpers ----------
  function showToast(message) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 2400);
  }

  function formatRelativeTime(ts) {
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 45) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function getActiveNote() {
    return state.notes.find((n) => n.id === state.activeId) || null;
  }

  function persistImmediate() {
    clearTimeout(saveTimer);
    Store.saveState(state);
    saveBadge.classList.remove('is-dirty');
    saveText.textContent = 'Saved';
  }

  function scheduleSave() {
    saveBadge.classList.add('is-dirty');
    saveText.textContent = 'Saving…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      Store.saveState(state);
      saveBadge.classList.remove('is-dirty');
      saveText.textContent = 'Saved';
    }, 260);
  }

  function isMobileViewport() {
    return window.innerWidth <= 768;
  }

  // ---------- Theme & Layout ----------
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const isDark = state.theme === 'dark';
    themeIconSun.hidden = !isDark;
    themeIconMoon.hidden = isDark;
    themeColorMeta.setAttribute('content', isDark ? '#111214' : '#FFFBEB');
  }

  function applyLayoutState() {
    appShell.classList.toggle('is-sidebar-collapsed', Boolean(state.sidebarCollapsed));
    appShell.classList.toggle('is-outline-open', Boolean(state.outlineOpen));
    appShell.classList.toggle('is-serif', Boolean(state.serifMode));
    toggleOutlineBtn.classList.toggle('is-active', Boolean(state.outlineOpen));
    toggleOutlineBtn.setAttribute('aria-pressed', String(Boolean(state.outlineOpen)));

    let effectiveMode = state.viewMode;
    if (isMobileViewport() && effectiveMode === 'split') {
      effectiveMode = 'edit';
    }
    editorStage.setAttribute('data-mode', effectiveMode);

    modeBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mode === state.viewMode);
    });

    const showToolbar = effectiveMode !== 'preview';
    formatToolbar.hidden = !showToolbar;

    if (mobileModeLabel) {
      mobileModeLabel.textContent = effectiveMode === 'preview' ? 'Edit' : 'Preview';
    }
  }

  // ---------- Sidebar Rendering ----------
  function getAllTags() {
    const counts = new Map();
    for (const note of state.notes) {
      if (note.trashed) continue;
      for (const tag of MD.extractTags(note.body)) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  function getFilteredNotes() {
    const q = searchQuery.trim().toLowerCase();
    return state.notes
      .filter((note) => {
        if (state.filter === 'trash') {
          if (!note.trashed) return false;
        } else {
          if (note.trashed) return false;
          if (state.filter === 'pinned' && !note.pinned) return false;
        }

        if (state.selectedTag && state.filter !== 'trash') {
          const tags = MD.extractTags(note.body);
          if (!tags.includes(state.selectedTag)) return false;
        }

        if (q) {
          const hay = `${note.title}\n${note.body}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  }

  function renderSidebar() {
    const activeNotes = state.notes.filter((n) => !n.trashed);
    countAll.textContent = String(activeNotes.length);
    countPinned.textContent = String(activeNotes.filter((n) => n.pinned).length);
    countTrash.textContent = String(state.notes.filter((n) => n.trashed).length);

    filterBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.filter === state.filter);
    });

    // Tags
    const tags = getAllTags();
    clearTagBtn.hidden = !state.selectedTag;
    tagCloud.innerHTML = '';
    if (tags.length === 0) {
      const emptyTag = document.createElement('span');
      emptyTag.className = 'tag-cloud-empty';
      emptyTag.textContent = 'Add #tags in notes';
      tagCloud.appendChild(emptyTag);
    } else {
      tags.forEach(([tag, count]) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'tag-chip' + (state.selectedTag === tag ? ' is-active' : '');
        chip.textContent = `${tag} (${count})`;
        chip.addEventListener('click', () => {
          state.selectedTag = state.selectedTag === tag ? null : tag;
          if (state.filter === 'trash') state.filter = 'all';
          Store.saveState(state);
          renderSidebar();
        });
        tagCloud.appendChild(chip);
      });
    }

    // Notes list
    const filtered = getFilteredNotes();
    const labelMap = { all: 'All Notes', pinned: 'Pinned Notes', trash: 'Trash' };
    notesListHeading.textContent = state.selectedTag
      ? `${labelMap[state.filter]} · ${state.selectedTag}`
      : labelMap[state.filter];

    noteList.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'sidebar-empty-state';
      empty.textContent = searchQuery ? 'No matching notes.' : 'No notes here yet.';
      noteList.appendChild(empty);
      return;
    }

    filtered.forEach((note) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'note-card' + (note.id === state.activeId ? ' is-active' : '');
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(note.id === state.activeId));

      const top = document.createElement('div');
      top.className = 'note-card-top';

      const title = document.createElement('span');
      title.className = 'note-card-title';
      title.textContent = note.title || 'Untitled note';
      top.appendChild(title);

      if (note.pinned && !note.trashed) {
        const pin = document.createElement('span');
        pin.className = 'note-pin-dot';
        pin.setAttribute('title', 'Pinned');
        pin.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';
        top.appendChild(pin);
      }

      const excerpt = document.createElement('div');
      excerpt.className = 'note-card-excerpt';
      excerpt.textContent = MD.getPlainExcerpt(note.body).slice(0, 120);

      const meta = document.createElement('div');
      meta.className = 'note-card-meta';
      const tags = MD.extractTags(note.body).slice(0, 2).join(' ');
      const tagSpan = document.createElement('span');
      tagSpan.textContent = tags || 'Note';
      const timeSpan = document.createElement('span');
      timeSpan.textContent = formatRelativeTime(note.updatedAt);
      meta.append(tagSpan, timeSpan);

      btn.append(top, excerpt, meta);
      btn.addEventListener('click', () => {
        selectNote(note.id);
        closeMobileDrawer();
      });

      noteList.appendChild(btn);
    });
  }

  // ---------- Active Note & Preview Rendering ----------
  function renderPreviewAndOutline(note) {
    const { html, headings } = MD.parse(note.body);
    markdownPreview.innerHTML = html || '<p class="muted-hint">Nothing to preview yet. Start typing Markdown…</p>';

    // Wire interactive checkboxes in preview
    markdownPreview.querySelectorAll('.task-checkbox').forEach((cb) => {
      cb.addEventListener('change', () => {
        if (note.trashed) return;
        const lineIdx = Number(cb.dataset.taskLine);
        const lines = (note.body || '').replace(/\r\n?/g, '\n').split('\n');
        if (lineIdx >= 0 && lineIdx < lines.length) {
          lines[lineIdx] = cb.checked
            ? lines[lineIdx].replace(/\[ \]/, '[x]')
            : lines[lineIdx].replace(/\[[xX]\]/, '[ ]');
          note.body = lines.join('\n');
          note.updatedAt = Date.now();
          noteBodyInput.value = note.body;
          updateNoteStats(note);
          renderPreviewAndOutline(note);
          renderSidebar();
          scheduleSave();
        }
      });
    });

    // Wire copy buttons on code blocks
    markdownPreview.querySelectorAll('[data-copy-code]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pre = btn.closest('.code-block-wrap')?.querySelector('pre code');
        if (!pre) return;
        try {
          await navigator.clipboard.writeText(pre.textContent || '');
          btn.textContent = 'Copied';
          setTimeout(() => { btn.textContent = 'Copy'; }, 1400);
        } catch (_) {
          showToast('Clipboard unavailable');
        }
      });
    });

    // Wire [[Wiki Links]]
    markdownPreview.querySelectorAll('.wiki-link').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const targetTitle = (link.dataset.wiki || '').trim();
        if (!targetTitle) return;
        openOrCreateWikiNote(targetTitle);
      });
    });

    // Wire inline #tags
    markdownPreview.querySelectorAll('.inline-tag').forEach((el) => {
      el.addEventListener('click', () => {
        const tag = (el.dataset.tag || '').toLowerCase();
        if (!tag) return;
        state.filter = 'all';
        state.selectedTag = state.selectedTag === tag ? null : tag;
        if (state.sidebarCollapsed) state.sidebarCollapsed = false;
        applyLayoutState();
        renderSidebar();
      });
    });

    // Render Outline & Backlinks panel
    outlineBody.innerHTML = '';

    const headingsGroup = document.createElement('div');
    const hTitle = document.createElement('div');
    hTitle.className = 'outline-group-title';
    hTitle.textContent = 'Headings';
    headingsGroup.appendChild(hTitle);

    if (headings.length === 0) {
      const none = document.createElement('div');
      none.className = 'outline-empty-state';
      none.textContent = 'No headings yet';
      headingsGroup.appendChild(none);
    } else {
      headings.forEach((h) => {
        const link = document.createElement('button');
        link.type = 'button';
        link.className = 'outline-link';
        link.dataset.level = String(Math.min(h.level, 3));
        link.textContent = h.text;
        link.addEventListener('click', () => {
          if (state.viewMode === 'edit') setViewMode('split');
          const targetEl = markdownPreview.querySelector(`#${CSS.escape(h.id)}`);
          if (targetEl) {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          if (isMobileViewport()) {
            state.outlineOpen = false;
            applyLayoutState();
          }
        });
        headingsGroup.appendChild(link);
      });
    }

    const backlinks = Store.getBacklinks(state.notes, note);
    const backlinksGroup = document.createElement('div');
    const bTitle = document.createElement('div');
    bTitle.className = 'outline-group-title';
    bTitle.textContent = `Backlinks (${backlinks.length})`;
    backlinksGroup.appendChild(bTitle);

    if (backlinks.length === 0) {
      const none = document.createElement('div');
      none.className = 'outline-empty-state';
      none.textContent = 'No notes link here yet';
      backlinksGroup.appendChild(none);
    } else {
      backlinks.forEach((src) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'outline-link';
        btn.textContent = src.title || 'Untitled note';
        btn.addEventListener('click', () => selectNote(src.id));
        backlinksGroup.appendChild(btn);
      });
    }

    outlineBody.append(headingsGroup, backlinksGroup);
  }

  function updateNoteStats(note) {
    const text = note.body || '';
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const mins = Math.max(1, Math.ceil(words / 200));
    noteUpdatedLabel.textContent = `Updated ${formatRelativeTime(note.updatedAt)}`;
    noteStatsLabel.textContent = `${words} words · ${mins} min read`;
    statusCounts.textContent = `${words} words · ${text.length} chars`;
  }

  function renderActiveNote() {
    const note = getActiveNote();
    if (!note) {
      noteWorkspace.hidden = true;
      emptyWorkspace.hidden = false;
      trashBanner.hidden = true;
      formatToolbar.hidden = true;
      outlineBody.innerHTML = '';
      return;
    }

    noteWorkspace.hidden = false;
    emptyWorkspace.hidden = true;
    trashBanner.hidden = !note.trashed;

    noteTitleInput.value = note.title;
    noteBodyInput.value = note.body;
    noteTitleInput.readOnly = note.trashed;
    noteBodyInput.readOnly = note.trashed;

    pinNoteBtn.classList.toggle('is-active', Boolean(note.pinned));
    pinNoteBtn.setAttribute('aria-pressed', String(Boolean(note.pinned)));
    trashNoteBtn.textContent = note.trashed ? 'Delete Forever' : 'Move to Trash';

    updateNoteStats(note);
    renderPreviewAndOutline(note);
    applyLayoutState();
  }

  // ---------- Note Operations ----------
  function selectNote(id) {
    state.activeId = id;
    Store.saveState(state);
    renderSidebar();
    renderActiveNote();
  }

  function createNewNote(initialTitle = '', initialBody = '') {
    const now = Date.now();
    const note = {
      id: Store.createId(),
      title: initialTitle || 'Untitled Note',
      body: initialBody || '# ' + (initialTitle || 'Untitled Note') + '\n\n',
      pinned: false,
      trashed: false,
      createdAt: now,
      updatedAt: now
    };
    state.notes.unshift(note);
    state.activeId = note.id;
    if (state.filter === 'trash') state.filter = 'all';
    state.selectedTag = null;
    persistImmediate();
    renderSidebar();
    renderActiveNote();
    closeMobileDrawer();
    if (state.viewMode === 'preview') setViewMode('edit');
    noteTitleInput.focus();
    noteTitleInput.select();
  }

  function openOrCreateWikiNote(title) {
    const existing = state.notes.find(
      (n) => !n.trashed && (n.title || '').trim().toLowerCase() === title.toLowerCase()
    );
    if (existing) {
      selectNote(existing.id);
      showToast(`Opened "${existing.title}"`);
    } else {
      createNewNote(title, `# ${title}\n\n`);
      showToast(`Created "${title}"`);
    }
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    Store.saveState(state);
    applyLayoutState();
  }

  function togglePinActiveNote() {
    const note = getActiveNote();
    if (!note || note.trashed) return;
    note.pinned = !note.pinned;
    note.updatedAt = Date.now();
    persistImmediate();
    renderSidebar();
    renderActiveNote();
    showToast(note.pinned ? 'Note pinned' : 'Note unpinned');
  }

  function duplicateActiveNote() {
    const note = getActiveNote();
    if (!note) return;
    const now = Date.now();
    const copy = {
      id: Store.createId(),
      title: `${note.title || 'Untitled'} (Copy)`,
      body: note.body,
      pinned: false,
      trashed: false,
      createdAt: now,
      updatedAt: now
    };
    state.notes.unshift(copy);
    state.activeId = copy.id;
    state.filter = 'all';
    persistImmediate();
    renderSidebar();
    renderActiveNote();
    showToast('Note duplicated');
  }

  function moveActiveToTrashOrDelete() {
    const note = getActiveNote();
    if (!note) return;
    if (!note.trashed) {
      note.trashed = true;
      note.pinned = false;
      note.updatedAt = Date.now();
      const next = state.notes.find((n) => !n.trashed);
      state.activeId = next ? next.id : null;
      persistImmediate();
      renderSidebar();
      renderActiveNote();
      showToast('Moved to Trash');
    } else {
      state.notes = state.notes.filter((n) => n.id !== note.id);
      const next = state.notes.find((n) => n.trashed) || state.notes[0];
      state.activeId = next ? next.id : null;
      persistImmediate();
      renderSidebar();
      renderActiveNote();
      showToast('Note permanently deleted');
    }
  }

  function restoreActiveNote() {
    const note = getActiveNote();
    if (!note) return;
    note.trashed = false;
    note.updatedAt = Date.now();
    state.filter = 'all';
    persistImmediate();
    renderSidebar();
    renderActiveNote();
    showToast('Note restored');
  }

  // ---------- Markdown Formatting Helpers ----------
  function applyFormat(fmt) {
    const note = getActiveNote();
    if (!note || note.trashed) return;
    if (state.viewMode === 'preview') setViewMode('edit');

    const ta = noteBodyInput;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const val = ta.value;
    const selected = val.slice(start, end);

    const wrap = (before, after, placeholder) => {
      const inner = selected || placeholder;
      const insert = before + inner + after;
      ta.setRangeText(insert, start, end, 'select');
      if (!selected) {
        ta.setSelectionRange(start + before.length, start + before.length + placeholder.length);
      }
    };

    const prefixLine = (prefix) => {
      const lineStart = val.lastIndexOf('\n', start - 1) + 1;
      ta.setRangeText(prefix, lineStart, lineStart, 'end');
    };

    switch (fmt) {
      case 'h1': prefixLine('# '); break;
      case 'h2': prefixLine('## '); break;
      case 'h3': prefixLine('### '); break;
      case 'bold': wrap('**', '**', 'bold text'); break;
      case 'italic': wrap('*', '*', 'italic text'); break;
      case 'strike': wrap('~~', '~~', 'strikethrough'); break;
      case 'code': wrap('`', '`', 'code'); break;
      case 'ul': prefixLine('- '); break;
      case 'ol': prefixLine('1. '); break;
      case 'task': prefixLine('- [ ] '); break;
      case 'quote': prefixLine('> '); break;
      case 'codeblock':
        wrap('```javascript\n', '\n```', '// code');
        break;
      case 'link':
        wrap('[', '](https://example.com)', selected || 'link text');
        break;
      case 'wikilink':
        wrap('[[', ']]', selected || 'Note Title');
        break;
      case 'table': {
        const tbl = '\n| Column 1 | Column 2 |\n| :--- | :--- |\n| Value 1 | Value 2 |\n';
        ta.setRangeText(tbl, start, end, 'end');
        break;
      }
      default:
        break;
    }

    ta.focus();
    note.body = ta.value;
    note.updatedAt = Date.now();
    updateNoteStats(note);
    renderPreviewAndOutline(note);
    renderSidebar();
    scheduleSave();
  }

  // ---------- Mobile Drawer ----------
  function closeMobileDrawer() {
    appShell.classList.remove('is-mobile-drawer-open');
  }

  // ---------- Command Palette ----------
  function buildPaletteItems(query) {
    const q = query.trim().toLowerCase();
    const commands = [
      { kind: 'cmd', title: 'New Note', sub: 'Ctrl+N', run: () => createNewNote() },
      { kind: 'cmd', title: 'Toggle Light / Dark Theme', sub: `Current: ${state.theme}`, run: () => toggleTheme() },
      { kind: 'cmd', title: 'Toggle Serif Reading Font', sub: state.serifMode ? 'On' : 'Off', run: () => toggleSerif() },
      { kind: 'cmd', title: 'Export Workspace Backup (.json)', sub: 'Download all notes', run: () => Store.exportWorkspaceBackup(state) }
    ];

    const active = getActiveNote();
    if (active) {
      commands.push({
        kind: 'cmd',
        title: 'Export Current Note (.md)',
        sub: active.title,
        run: () => Store.exportNoteMarkdown(active)
      });
    }

    const noteItems = state.notes
      .filter((n) => !n.trashed)
      .map((n) => ({
        kind: 'note',
        title: n.title || 'Untitled note',
        sub: MD.getPlainExcerpt(n.body).slice(0, 65),
        run: () => selectNote(n.id)
      }));

    const all = [...noteItems, ...commands];
    if (!q) return all.slice(0, 12);
    return all.filter((item) => `${item.title} ${item.sub}`.toLowerCase().includes(q)).slice(0, 14);
  }

  function renderPalette() {
    paletteItems = buildPaletteItems(paletteInput.value);
    if (paletteIndex >= paletteItems.length) paletteIndex = 0;
    paletteResults.innerHTML = '';

    if (paletteItems.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'palette-empty-state';
      empty.textContent = 'No matching notes or commands.';
      paletteResults.appendChild(empty);
      return;
    }

    paletteItems.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-item' + (idx === paletteIndex ? ' is-selected' : '');
      btn.setAttribute('role', 'option');

      const left = document.createElement('div');
      left.className = 'palette-item-left';
      const title = document.createElement('div');
      title.className = 'palette-item-title';
      title.textContent = item.title;
      const sub = document.createElement('div');
      sub.className = 'palette-item-sub';
      sub.textContent = item.sub;
      left.append(title, sub);

      const badge = document.createElement('span');
      badge.className = 'count-pill';
      badge.textContent = item.kind === 'note' ? 'Note' : 'Action';

      btn.append(left, badge);
      btn.addEventListener('click', () => {
        closePalette();
        item.run();
      });
      paletteResults.appendChild(btn);
    });
  }

  function openPalette() {
    paletteModal.hidden = false;
    paletteInput.value = '';
    paletteIndex = 0;
    renderPalette();
    paletteInput.focus();
  }

  function closePalette() {
    paletteModal.hidden = true;
  }

  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    Store.saveState(state);
  }

  function toggleSerif() {
    state.serifMode = !state.serifMode;
    applyLayoutState();
    Store.saveState(state);
    showToast(state.serifMode ? 'Serif reading font enabled' : 'Sans-serif font enabled');
  }

  // ---------- Import Handler ----------
  const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
  const MAX_IMPORT_NOTES = 5000;

  async function handleImport(file) {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      showToast('File exceeds 10 MB import limit');
      return;
    }
    const text = await file.text();

    if (file.name.toLowerCase().endsWith('.json')) {
      try {
        const parsed = JSON.parse(text, (key, value) => (
          key === '__proto__' || key === 'constructor' || key === 'prototype' ? undefined : value
        ));
        const importedNotes = Array.isArray(parsed) ? parsed : (parsed && parsed.notes);
        if (!Array.isArray(importedNotes)) throw new Error('Invalid format');
        const existingIds = new Set(state.notes.map((n) => n.id));
        let added = 0;
        importedNotes.slice(0, MAX_IMPORT_NOTES).forEach((n) => {
          if (n && typeof n === 'object' && typeof n.body === 'string') {
            const rawId = typeof n.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(n.id) ? n.id : null;
            const id = rawId && !existingIds.has(rawId) ? rawId : Store.createId();
            existingIds.add(id);
            state.notes.unshift({
              id,
              title: String(n.title || 'Imported Note').slice(0, 240),
              body: n.body,
              pinned: Boolean(n.pinned),
              trashed: Boolean(n.trashed),
              createdAt: Number.isFinite(Number(n.createdAt)) ? Number(n.createdAt) : Date.now(),
              updatedAt: Number.isFinite(Number(n.updatedAt)) ? Number(n.updatedAt) : Date.now()
            });
            added++;
          }
        });
        if (added > 0 && state.notes[0]) state.activeId = state.notes[0].id;
        persistImmediate();
        renderSidebar();
        renderActiveNote();
        showToast(`Imported ${added} note${added === 1 ? '' : 's'}`);
      } catch (_) {
        showToast('Could not parse JSON backup');
      }
      return;
    }

    const baseTitle = file.name.replace(/\.(md|markdown|txt)$/i, '');
    createNewNote(baseTitle, text);
    showToast(`Imported "${file.name}"`);
  }

  // ---------- Event Bindings ----------
  sidebarSearch.addEventListener('input', () => {
    searchQuery = sidebarSearch.value;
    renderSidebar();
  });

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.filter;
      if (state.filter === 'trash') state.selectedTag = null;
      Store.saveState(state);
      renderSidebar();
      const firstVisible = getFilteredNotes()[0];
      if (firstVisible && (!getActiveNote() || !getFilteredNotes().some((n) => n.id === state.activeId))) {
        selectNote(firstVisible.id);
      }
    });
  });

  clearTagBtn.addEventListener('click', () => {
    state.selectedTag = null;
    Store.saveState(state);
    renderSidebar();
  });

  newNoteBtn.addEventListener('click', () => createNewNote());
  emptyNewNoteBtn.addEventListener('click', () => createNewNote());
  mobileNewBtn.addEventListener('click', () => createNewNote());

  importFileBtn.addEventListener('click', () => importFileInput.click());
  importFileInput.addEventListener('change', (e) => {
    handleImport(e.target.files[0]);
    importFileInput.value = '';
  });

  themeToggleBtn.addEventListener('click', toggleTheme);

  toggleSidebarBtn.addEventListener('click', () => {
    if (isMobileViewport()) {
      appShell.classList.toggle('is-mobile-drawer-open');
    } else {
      state.sidebarCollapsed = !state.sidebarCollapsed;
      Store.saveState(state);
      applyLayoutState();
    }
  });

  mobileBackdrop.addEventListener('click', () => {
    appShell.classList.remove('is-mobile-drawer-open');
    if (isMobileViewport()) {
      state.outlineOpen = false;
      applyLayoutState();
    }
  });

  mobileNotesBtn.addEventListener('click', () => {
    appShell.classList.toggle('is-mobile-drawer-open');
  });

  mobileModeBtn.addEventListener('click', () => {
    const cur = editorStage.getAttribute('data-mode');
    setViewMode(cur === 'preview' ? 'edit' : 'preview');
  });

  mobileSearchBtn.addEventListener('click', openPalette);

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => setViewMode(btn.dataset.mode));
  });

  pinNoteBtn.addEventListener('click', togglePinActiveNote);

  toggleOutlineBtn.addEventListener('click', () => {
    state.outlineOpen = !state.outlineOpen;
    Store.saveState(state);
    applyLayoutState();
  });

  closeOutlineBtn.addEventListener('click', () => {
    state.outlineOpen = false;
    Store.saveState(state);
    applyLayoutState();
  });

  // Dropdown Menu
  moreMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = moreMenu.hidden;
    moreMenu.hidden = !isHidden;
    moreMenuBtn.setAttribute('aria-expanded', String(isHidden));
  });

  document.addEventListener('click', (e) => {
    if (!moreMenu.hidden && !moreMenu.contains(e.target) && e.target !== moreMenuBtn) {
      moreMenu.hidden = true;
      moreMenuBtn.setAttribute('aria-expanded', 'false');
    }
  });

  toggleFontBtn.addEventListener('click', () => {
    moreMenu.hidden = true;
    toggleSerif();
  });

  duplicateNoteBtn.addEventListener('click', () => {
    moreMenu.hidden = true;
    duplicateActiveNote();
  });

  exportMdBtn.addEventListener('click', () => {
    moreMenu.hidden = true;
    const note = getActiveNote();
    if (note) Store.exportNoteMarkdown(note);
  });

  exportHtmlBtn.addEventListener('click', () => {
    moreMenu.hidden = true;
    const note = getActiveNote();
    if (note) Store.exportNoteHtml(note, markdownPreview.innerHTML);
  });

  exportBackupBtn.addEventListener('click', () => {
    moreMenu.hidden = true;
    Store.exportWorkspaceBackup(state);
    showToast('Backup downloaded');
  });

  printNoteBtn.addEventListener('click', () => {
    moreMenu.hidden = true;
    if (state.viewMode === 'edit') setViewMode('preview');
    setTimeout(() => window.print(), 80);
  });

  trashNoteBtn.addEventListener('click', () => {
    moreMenu.hidden = true;
    moveActiveToTrashOrDelete();
  });

  restoreNoteBtn.addEventListener('click', restoreActiveNote);
  deleteForeverBtn.addEventListener('click', moveActiveToTrashOrDelete);

  // Formatting buttons
  formatToolbar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fmt]');
    if (btn) applyFormat(btn.dataset.fmt);
  });

  // Editor inputs
  noteTitleInput.addEventListener('input', () => {
    const note = getActiveNote();
    if (!note || note.trashed) return;
    note.title = noteTitleInput.value;
    note.updatedAt = Date.now();
    updateNoteStats(note);
    renderSidebar();
    scheduleSave();
  });

  noteBodyInput.addEventListener('input', () => {
    const note = getActiveNote();
    if (!note || note.trashed) return;
    note.body = noteBodyInput.value;
    note.updatedAt = Date.now();
    updateNoteStats(note);
    renderPreviewAndOutline(note);
    renderSidebar();
    scheduleSave();
  });

  // Tab indentation & Enter continuation in editor
  noteBodyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = noteBodyInput.selectionStart;
      const end = noteBodyInput.selectionEnd;
      noteBodyInput.setRangeText('  ', start, end, 'end');
      noteBodyInput.dispatchEvent(new Event('input'));
    }
  });

  // Command Palette
  openPaletteBtn.addEventListener('click', openPalette);
  closePaletteBtn.addEventListener('click', closePalette);
  paletteModal.addEventListener('click', (e) => {
    if (e.target === paletteModal) closePalette();
  });
  paletteInput.addEventListener('input', () => {
    paletteIndex = 0;
    renderPalette();
  });
  paletteInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (paletteItems.length) {
        paletteIndex = (paletteIndex + 1) % paletteItems.length;
        renderPalette();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (paletteItems.length) {
        paletteIndex = (paletteIndex - 1 + paletteItems.length) % paletteItems.length;
        renderPalette();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const picked = paletteItems[paletteIndex];
      if (picked) {
        closePalette();
        picked.run();
      }
    } else if (e.key === 'Escape') {
      closePalette();
    }
  });

  // Global Shortcuts
  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') {
      if (!paletteModal.hidden) closePalette();
      if (!moreMenu.hidden) moreMenu.hidden = true;
      closeMobileDrawer();
      return;
    }

    if (!mod) return;

    const key = e.key.toLowerCase();
    if (key === 'k') {
      e.preventDefault();
      paletteModal.hidden ? openPalette() : closePalette();
    } else if (key === 'n') {
      e.preventDefault();
      createNewNote();
    } else if (key === '\\') {
      e.preventDefault();
      state.sidebarCollapsed = !state.sidebarCollapsed;
      Store.saveState(state);
      applyLayoutState();
    } else if (key === 'e') {
      e.preventDefault();
      const order = isMobileViewport() ? ['edit', 'preview'] : ['edit', 'split', 'preview'];
      const cur = order.indexOf(state.viewMode);
      setViewMode(order[(cur + 1) % order.length]);
    } else if (document.activeElement === noteBodyInput && key === 'b') {
      e.preventDefault();
      applyFormat('bold');
    } else if (document.activeElement === noteBodyInput && key === 'i') {
      e.preventDefault();
      applyFormat('italic');
    }
  });

  window.addEventListener('resize', applyLayoutState);

  // PWA Install Prompt & Service Worker
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installPwaBtn.hidden = false;
  });

  installPwaBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      installPwaBtn.hidden = true;
      showToast('Folio installed');
    }
    deferredInstallPrompt = null;
  });

  if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // Initial Render
  applyTheme();
  applyLayoutState();
  renderSidebar();
  renderActiveNote();
})();
