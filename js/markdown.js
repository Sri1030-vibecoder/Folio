/* ==========================================================================
   Folio — Zero-Dependency XSS-Safe Markdown Engine
   Supports GFM-style tables, task lists, fenced code blocks, callouts,
   #tags, and [[Wiki Links]], and returns heading metadata for Outline.
   ========================================================================== */

(function (global) {
  'use strict';

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(rawUrl) {
    const cleaned = String(rawUrl || '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (!cleaned) return '#';
    if (
      cleaned.startsWith('#') ||
      cleaned.startsWith('/') ||
      cleaned.startsWith('./') ||
      cleaned.startsWith('../')
    ) {
      return cleaned;
    }
    try {
      const parsed = new URL(cleaned, 'https://example.invalid');
      if (['http:', 'https:', 'mailto:'].includes(parsed.protocol)) {
        return cleaned;
      }
    } catch (_) {
      return '#';
    }
    return '#';
  }

  function slugify(text, seen) {
    const base = text
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'section';
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  }

  function renderInline(text) {
    // Protect inline code spans first so markdown syntax inside backticks is untouched
    const codeTokens = [];
    let tokenized = text.replace(/`([^`\n]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${escapeHtml(code)}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });

    // Escape remaining HTML
    tokenized = escapeHtml(tokenized);

    // [[Wiki Links]] or [[Target|Label]]
    tokenized = tokenized.replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g, (_, target, alias) => {
      const cleanTarget = target.trim();
      const label = (alias || cleanTarget).trim();
      return `<a href="#" class="wiki-link" data-wiki="${escapeHtml(cleanTarget)}">${label}</a>`;
    });

    // Markdown links [label](url)
    tokenized = tokenized.replace(/\[([^\]]+)\]\(([^)\s]+(?:\s+"[^"]*")?)\)/g, (_, label, rawHref) => {
      const urlOnly = rawHref.replace(/\s+"[^"]*"$/, '');
      const safeHref = escapeHtml(sanitizeUrl(urlOnly));
      const isExternal = /^https?:\/\//i.test(safeHref);
      const rel = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `<a href="${safeHref}"${rel}>${label}</a>`;
    });

    // Strikethrough
    tokenized = tokenized.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');

    // Bold (** or __)
    tokenized = tokenized.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    tokenized = tokenized.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');

    // Italic (* or _)
    tokenized = tokenized.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    tokenized = tokenized.replace(/(^|[^\w])_([^_\n]+)_(?=[^\w]|$)/g, '$1<em>$2</em>');

    // Inline #tags (avoid hex colors or URLs)
    tokenized = tokenized.replace(/(^|\s)(#[a-zA-Z][\w-]{1,30})\b/g, '$1<span class="inline-tag" data-tag="$2">$2</span>');

    // Restore inline code
    return tokenized.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)]);
  }

  function splitTableRow(line) {
    let trimmed = line.trim();
    if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
    if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
    return trimmed.split('|').map((cell) => cell.trim());
  }

  function isTableSeparator(line) {
    const cells = splitTableRow(line);
    return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
  }

  function getTableAlignments(line) {
    return splitTableRow(line).map((c) => {
      if (c.startsWith(':') && c.endsWith(':')) return 'center';
      if (c.endsWith(':')) return 'right';
      return 'left';
    });
  }

  function parseMarkdown(source) {
    const raw = (source || '').replace(/\r\n?/g, '\n');
    const lines = raw.split('\n');
    const headings = [];
    const seenSlugs = new Map();
    const out = [];

    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Blank line
      if (/^\s*$/.test(line)) {
        i++;
        continue;
      }

      // Fenced code block ```
      const fenceMatch = line.match(/^```([\w.+-]*)\s*$/);
      if (fenceMatch) {
        const lang = fenceMatch[1] || 'text';
        const codeLines = [];
        i++;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) {
          codeLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++; // consume closing ```
        const escapedCode = escapeHtml(codeLines.join('\n'));
        out.push(
          `<div class="code-block-wrap">` +
            `<div class="code-block-header"><span>${escapeHtml(lang)}</span>` +
            `<button type="button" class="code-copy-btn" data-copy-code>Copy</button></div>` +
            `<pre><code>${escapedCode}</code></pre>` +
          `</div>`
        );
        continue;
      }

      // Horizontal rule
      if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        out.push('<hr>');
        i++;
        continue;
      }

      // ATX Headings
      const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const rawText = headingMatch[2].trim();
        const id = slugify(rawText, seenSlugs);
        headings.push({ level, text: rawText, id });
        out.push(`<h${level} id="${id}">${renderInline(rawText)}</h${level}>`);
        i++;
        continue;
      }

      // Blockquote / Callout
      if (/^\s*>/.test(line)) {
        const quoteLines = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) {
          quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        const first = quoteLines[0] || '';
        const calloutMatch = first.match(/^\[!(NOTE|TIP|WARNING|IMPORTANT)\]\s*(.*)$/i);
        if (calloutMatch) {
          const kind = calloutMatch[1].toLowerCase();
          const rest = [calloutMatch[2], ...quoteLines.slice(1)]
            .filter(Boolean)
            .map((l) => `<p>${renderInline(l)}</p>`)
            .join('');
          out.push(
            `<div class="callout callout-${kind}">` +
              `<div class="callout-title">${escapeHtml(calloutMatch[1].toUpperCase())}</div>` +
              `${rest}` +
            `</div>`
          );
        } else {
          const inner = quoteLines
            .filter((l) => l.trim().length > 0)
            .map((l) => `<p>${renderInline(l)}</p>`)
            .join('');
          out.push(`<blockquote>${inner}</blockquote>`);
        }
        continue;
      }

      // GFM Table
      if (
        line.includes('|') &&
        i + 1 < lines.length &&
        isTableSeparator(lines[i + 1])
      ) {
        const headers = splitTableRow(line);
        const aligns = getTableAlignments(lines[i + 1]);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && !/^\s*$/.test(lines[i])) {
          rows.push(splitTableRow(lines[i]));
          i++;
        }
        const ths = headers
          .map((h, idx) => `<th class="align-${aligns[idx] || 'left'}">${renderInline(h)}</th>`)
          .join('');
        const trs = rows
          .map((row) => {
            const tds = headers
              .map((_, idx) => `<td class="align-${aligns[idx] || 'left'}">${renderInline(row[idx] || '')}</td>`)
              .join('');
            return `<tr>${tds}</tr>`;
          })
          .join('');
        out.push(`<div class="table-scroll"><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`);
        continue;
      }

      // Unordered / Task List
      if (/^\s*[-*+]\s+/.test(line)) {
        const items = [];
        let isTaskList = false;
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          const itemLine = lines[i];
          const taskMatch = itemLine.match(/^\s*[-*+]\s+\[([ xX])\]\s*(.*)$/);
          if (taskMatch) {
            isTaskList = true;
            const checked = taskMatch[1].toLowerCase() === 'x';
            items.push(
              `<li class="task-item${checked ? ' is-checked' : ''}">` +
                `<input type="checkbox" class="task-checkbox" data-task-line="${i}"${checked ? ' checked' : ''} aria-label="Toggle task">` +
                `<span>${renderInline(taskMatch[2])}</span>` +
              `</li>`
            );
          } else {
            const text = itemLine.replace(/^\s*[-*+]\s+/, '');
            items.push(`<li>${renderInline(text)}</li>`);
          }
          i++;
        }
        out.push(`<ul${isTaskList ? ' class="task-list"' : ''}>${items.join('')}</ul>`);
        continue;
      }

      // Ordered List
      if (/^\s*\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          const text = lines[i].replace(/^\s*\d+\.\s+/, '');
          items.push(`<li>${renderInline(text)}</li>`);
          i++;
        }
        out.push(`<ol>${items.join('')}</ol>`);
        continue;
      }

      // Paragraph (accumulate contiguous normal lines)
      const paraLines = [];
      while (
        i < lines.length &&
        !/^\s*$/.test(lines[i]) &&
        !/^```/.test(lines[i]) &&
        !/^#{1,6}\s+/.test(lines[i]) &&
        !/^\s*>/.test(lines[i]) &&
        !/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i]) &&
        !/^\s*[-*+]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i])
      ) {
        paraLines.push(lines[i]);
        i++;
      }
      out.push(`<p>${paraLines.map((l) => renderInline(l)).join('<br>')}</p>`);
    }

    return {
      html: out.join('\n'),
      headings
    };
  }

  function extractTags(source) {
    const cleaned = (source || '').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]+`/g, '');
    const matches = cleaned.match(/(?:^|\s)(#[a-zA-Z][\w-]{1,30})\b/g) || [];
    const set = new Set();
    for (const m of matches) {
      set.add(m.trim().toLowerCase());
    }
    return Array.from(set).sort();
  }

  function extractWikiLinks(source) {
    const cleaned = (source || '').replace(/```[\s\S]*?```/g, '');
    const set = new Set();
    const re = /\[\[([^\]|\n]+)(?:\|[^\]\n]+)?\]\]/g;
    let m;
    while ((m = re.exec(cleaned)) !== null) {
      set.add(m[1].trim());
    }
    return Array.from(set);
  }

  function getPlainExcerpt(source) {
    const text = (source || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/[*_~`>\[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return text || 'Empty note';
  }

  global.FolioMarkdown = {
    parse: parseMarkdown,
    extractTags,
    extractWikiLinks,
    getPlainExcerpt,
    escapeHtml
  };
})(window);
