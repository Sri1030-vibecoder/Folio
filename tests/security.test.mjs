import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadMarkdownEngine() {
  const ctx = { window: {}, URL };
  const source = fs.readFileSync(path.join(ROOT, 'js', 'markdown.js'), 'utf8');
  vm.runInNewContext(source, ctx);
  return ctx.window.FolioMarkdown;
}

test('escapes script tags and event handlers across Markdown constructs', () => {
  const md = loadMarkdownEngine();
  const payload = [
    '# <script>alert(1)</script>',
    '',
    'Paragraph with <img src=x onerror=alert(1)> and **<svg onload=alert(2)>**.',
    '',
    '- [ ] <iframe src="javascript:alert(3)"></iframe>',
    '',
    '| Col <script>x</script> | Val |',
    '| :--- | ---: |',
    '| <b onmouseover=alert(4)>hover</b> | ok |',
    '',
    '[[<script>evil</script>]]'
  ].join('\n');

  const { html } = md.parse(payload);
  assert.equal(/<(script|img|iframe|svg)\b/i.test(html), false);
  assert.equal(/<[^>]+on(error|load|mouseover)=/i.test(html), false);
  assert.equal(html.includes('&lt;script&gt;'), true);
});

test('blocks dangerous URL schemes and control-character bypasses', () => {
  const md = loadMarkdownEngine();
  const cases = [
    '[bad1](javascript:alert(1))',
    '[bad2](JaVaScRiPt:alert(1))',
    '[bad3](java\tscript:alert(1))',
    '[bad4](data:text/html,<script>alert(1)</script>)',
    '[bad5](vbscript:msgbox(1))',
    '[bad6](data:image/svg+xml,<svg onload=alert(1)>)'
  ];

  for (const c of cases) {
    const { html } = md.parse(c);
    assert.equal(/href="(javascript|data|vbscript)/i.test(html), false, `Unsafe href leaked for: ${c}`);
    assert.equal(/<(script|svg)\b/i.test(html), false, `Unsafe tag leaked for: ${c}`);
  }

  const safe = md.parse('[ok](https://example.com) and [mail](mailto:hi@example.com) and [top](#top)');
  assert.equal(safe.html.includes('href="https://example.com"'), true);
  assert.equal(safe.html.includes('rel="noopener noreferrer"'), true);
  assert.equal(safe.html.includes('href="mailto:hi@example.com"'), true);
  assert.equal(safe.html.includes('href="#top"'), true);
});

test('enforces strict CSP readiness with no inline styles or inline scripts', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const mdJs = fs.readFileSync(path.join(ROOT, 'js', 'markdown.js'), 'utf8');

  assert.equal(indexHtml.includes('http-equiv="Content-Security-Policy"'), true);
  assert.equal(indexHtml.includes("style-src 'self'"), true);
  assert.equal(/\sstyle="/i.test(indexHtml), false);
  assert.equal(/<script(?![^>]*\bsrc=)/i.test(indexHtml), false);

  assert.equal(/\.style\./.test(appJs), false);
  assert.equal(/\sstyle="/i.test(appJs), false);
  assert.equal(/\sstyle="/i.test(mdJs), false);
});
