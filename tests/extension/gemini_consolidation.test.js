'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..', '..');
const MultiPlatform = require(path.join(root, 'extension/src/platforms/multi_platform_adapter.js'));

function mkEl(tag, attrs = {}, cls = '', children = []) {
  const node = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    className: cls,
    childNodes: children,
    parentNode: null,
    get textContent() {
      return (this.childNodes || []).map(c => c.textContent || '').join('');
    },
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null;
    },
    closest(sel) {
      const want = sel.split(',').map(s => s.trim().toLowerCase());
      let cur = this;
      while (cur) {
        const t = (cur.tagName || '').toLowerCase();
        const classes = String(cur.className || '').split(/\s+/).filter(Boolean);
        for (const w of want) {
          if (w.startsWith('.') && classes.includes(w.slice(1))) return cur;
          if (!w.startsWith('.') && t === w) return cur;
        }
        cur = cur.parentNode;
      }
      return null;
    },
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    },
    querySelectorAll(sel) {
      const selectors = sel.split(',').map(s => s.trim()).filter(Boolean);
      const out = [];
      const matchesOne = (n, single) => {
        if (!n || n.nodeType !== 1) return false;
        const parts = single.split(/\s+/).filter(Boolean);
        const leaf = parts[parts.length - 1];
        const matchPart = (el, part) => {
          const t = (el.tagName || '').toLowerCase();
          const classes = String(el.className || '').split(/\s+/).filter(Boolean);
          if (part === '*') return true;
          if (part.startsWith('.')) return classes.includes(part.slice(1));
          if (part.startsWith('[')) {
            const m = part.match(/^\[([^=\]]+)="([^"]+)"\]$/);
            return m ? el.getAttribute(m[1]) === m[2] : false;
          }
          return t === part.toLowerCase();
        };
        if (!matchPart(n, leaf)) return false;
        if (parts.length === 1) return true;
        let cur = n.parentNode;
        let pIdx = parts.length - 2;
        while (cur && pIdx >= 0) {
          if (matchPart(cur, parts[pIdx])) pIdx--;
          cur = cur.parentNode;
        }
        return pIdx < 0;
      };
      const walk = n => {
        if (!n || n.nodeType !== 1) return;
        if (selectors.some(s => matchesOne(n, s))) out.push(n);
        for (const c of (n.childNodes || [])) walk(c);
      };
      for (const c of (this.childNodes || [])) walk(c);
      return out;
    }
  };
  for (const c of children) {
    if (c && typeof c === 'object') c.parentNode = node;
  }
  return node;
}

const mkText = value => ({ nodeType: 3, textContent: value });

test('Manifest includes Google media host permissions and web_accessible_resources for Gemini and Claude', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'extension/manifest.json'), 'utf8'));
  assert.ok(manifest.host_permissions.includes('https://lh3.google.com/*'));
  assert.ok(manifest.host_permissions.includes('https://*.usercontent.google.com/*'));
  const war = manifest.web_accessible_resources?.[0]?.matches || [];
  assert.ok(war.includes('https://gemini.google.com/*'));
  assert.ok(war.includes('https://claude.ai/*'));
});

test('Popup and Workspace support Gemini Gems URLs and Workspace auto-injects multi-platform scripts for Gemini/Claude', () => {
  const popupCode = fs.readFileSync(path.join(root, 'extension/src/popup/popup.js'), 'utf8');
  const workspaceCode = fs.readFileSync(path.join(root, 'extension/src/workspace/workspace.js'), 'utf8');

  // Verify Gem URL regex in popup.js and workspace.js
  assert.match(popupCode, /gem\\\/\[\^\/\]\+/);
  assert.match(workspaceCode, /gem\\\/\[\^\/\]\+/);

  // Verify safeTabMessagingWithAutoInject routes gemini/claude to multi_platform scripts
  const injectIdx = workspaceCode.indexOf('async function safeTabMessagingWithAutoInject');
  assert.ok(injectIdx !== -1);
  const injectSlice = workspaceCode.slice(injectIdx, injectIdx + 1200);
  assert.ok(injectSlice.includes("src/platforms/multi_platform_adapter.js"));
  assert.ok(injectSlice.includes("src/content/multi_platform_content.js"));
  assert.ok(injectSlice.includes("targetPlatform === 'gemini' || targetPlatform === 'claude'"));

  // Verify detectPlatform handles standard /app/, /u/1/app/, and /gem/<gemId>/<convId>
  assert.deepEqual(
    MultiPlatform.detectPlatform('https://gemini.google.com/gem/my-gem-123/conv_abc_99'),
    { platform: 'gemini', label: 'Gemini', conversationId: 'conv_abc_99' }
  );
  assert.deepEqual(
    MultiPlatform.detectPlatform('https://gemini.google.com/u/1/app/conv_u1_42'),
    { platform: 'gemini', label: 'Gemini', conversationId: 'conv_u1_42' }
  );
});

test('Gemini DOM extraction cleans titles, code-blocks, KaTeX math, and table footers', () => {
  const codeBlock = mkEl('code-block', {}, '', [
    mkEl('div', {}, 'code-block-decoration', [
      mkEl('span', {}, '', [mkText('Python')]),
      mkEl('button', {}, '', [mkText('Copiar código')])
    ]),
    mkEl('pre', {}, '', [
      mkEl('code', {}, 'code-container', [mkText('print("hola mundo")')])
    ])
  ]);

  const inlineMath = mkEl('span', { 'data-math': 'E = mc^2' }, 'math-inline', [
    mkEl('span', {}, 'katex-mathml', [mkText('E = mc^2')]),
    mkEl('span', {}, 'katex-html', [mkText('E = mc2')])
  ]);

  const blockMath = mkEl('div', { 'data-math': '\\int_0^1 x^2\\,dx = \\frac{1}{3}' }, 'math-block', [
    mkEl('span', {}, 'katex-mathml', [mkText('integral')]),
    mkEl('span', {}, 'katex-html', [mkText('integral')])
  ]);

  const tableWithFooter = mkEl('div', {}, 'table-block', [
    mkEl('table', {}, '', [
      mkEl('tr', {}, '', [mkEl('th', {}, '', [mkText('Clave')]), mkEl('th', {}, '', [mkText('Valor')])]),
      mkEl('tr', {}, '', [mkText(''), mkEl('td', {}, '', [mkText('A')]), mkEl('td', {}, '', [mkText('1')])])
    ]),
    mkEl('div', {}, 'table-footer', [
      mkEl('export-to-sheets-button', {}, '', [mkText('Exportar a Hojas de cálculo')])
    ])
  ]);

  const userTurn = mkEl('user-query', {}, '', [
    mkEl('p', {}, 'query-text', [mkText('Explica energía relativista y muestra un ejemplo en Python')])
  ]);
  const modelTurn = mkEl('model-response', {}, '', [
    mkEl('message-content', {}, '', [
      mkEl('div', {}, 'markdown', [
        mkEl('p', {}, '', [mkText('La fórmula es '), inlineMath, mkText('.')]),
        blockMath,
        codeBlock,
        tableWithFooter
      ])
    ])
  ]);

  // 1. Generic document.title ("Google Gemini") falls back to DOM conversation title when present
  const docWithDomTitle = {
    title: 'Google Gemini',
    querySelector: sel => sel.includes('conversation-title')
      ? { textContent: 'Relatividad y Python' }
      : null,
    querySelectorAll: () => [userTurn, modelTurn]
  };
  const conv1 = MultiPlatform.extractGeminiDom(docWithDomTitle, 'https://gemini.google.com/app/gem_fmt_1');
  assert.equal(conv1.title, 'Relatividad y Python');

  // 2. When DOM title is also absent, derive title from first user message instead of "Google Gemini"
  const docNoDomTitle = {
    title: 'Google Gemini',
    querySelector: () => null,
    querySelectorAll: () => [userTurn, modelTurn]
  };
  const conv2 = MultiPlatform.extractGeminiDom(docNoDomTitle, 'https://gemini.google.com/app/gem_fmt_2');
  assert.equal(conv2.title, 'Explica energía relativista y muestra un ejemplo en Python');

  const md = conv1.messages[1].text;
  assert.ok(md.includes('La fórmula es $E = mc^2$.'), 'Inline data-math must serialize cleanly without duplication');
  assert.ok(!md.includes('E = mc2'), 'KaTeX HTML duplicate must not appear when data-math is present');
  assert.ok(md.includes('$$\n\\int_0^1 x^2\\,dx = \\frac{1}{3}\n$$'), 'Block data-math must serialize as fenced $$ block');
  assert.ok(md.includes('```python\nprint("hola mundo")\n```'), 'Gemini code-block language must populate fence');
  assert.ok(!md.includes('\nPython\n'), 'Code block header language must not leak as loose text');
  assert.ok(!md.includes('Copiar código'), 'Copy button text must be stripped');
  assert.ok(md.includes('| Clave | Valor |') && md.includes('| A | 1 |'), 'Table must serialize cleanly');
  assert.ok(!md.includes('Exportar a Hojas de cálculo'), 'Table footer export button must be stripped');
});

test('multi_platform_content avoids false STALE_DOM on short shared intro phrase and debounces MutationObserver', async () => {
  const listeners = [];
  let currentHref = 'https://gemini.google.com/app/aaaaaaaaaaaa';
  let turns = [
    { role: 'user', text: 'Saluda brevemente' },
    { role: 'assistant', text: 'Claro, aquí tienes:' }
  ];
  let extractCalls = 0;
  let observerCallback = null;

  const adapter = {
    detectPlatform(u) {
      const m = String(u || '').match(/\/app\/([a-zA-Z0-9_-]+)/);
      return m ? { platform: 'gemini', label: 'Gemini', conversationId: m[1] } : null;
    },
    extractClaudeDom(_doc, u) { return this.extractGeminiDom(_doc, u); },
    extractGeminiDom(_doc, u) {
      extractCalls++;
      const m = String(u || '').match(/\/app\/([a-zA-Z0-9_-]+)/);
      return {
        canonicalId: `conv_gemini_${m[1]}`,
        title: 'Gemini',
        source: { platform: 'gemini', conversationId: m[1], url: u },
        messages: turns.map((t, i) => ({
          id: `m_${i}`,
          role: t.role,
          isConversational: true,
          text: t.text,
          content: { text: t.text },
          attachments: []
        })),
        attachments: []
      };
    }
  };

  const historyObj = {
    pushState(_s, _t, nextUrl) { currentHref = nextUrl; },
    replaceState(_s, _t, nextUrl) { currentHref = nextUrl; }
  };

  class MockMutationObserver {
    constructor(cb) { observerCallback = cb; }
    observe() {}
    disconnect() {}
  }

  const sandbox = {
    window: {
      location: { get href() { return currentHref; } },
      addEventListener() {}
    },
    history: historyObj,
    document: { querySelector: () => null, body: {} },
    MutationObserver: MockMutationObserver,
    chrome: {
      runtime: {
        id: 'test-ext',
        onMessage: { addListener(fn) { listeners.push(fn); } }
      }
    },
    globalThis: null,
    Lossy: { MultiPlatform: adapter },
    AbortController,
    setTimeout,
    clearTimeout
  };
  sandbox.globalThis = sandbox;
  const code = fs.readFileSync(path.join(root, 'extension/src/content/multi_platform_content.js'), 'utf8');
  vm.runInNewContext(code, sandbox);

  const callMsg = msg => new Promise(resolve => {
    listeners[0](msg, { id: 'test-ext' }, resolve);
  });

  // 1. Capture conversation A with short generic assistant intro
  const resA = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'aaaaaaaaaaaa' });
  assert.equal(resA.success, true);

  // 2. Burst of 50 streaming mutations must be debounced (not 50 synchronous extractions)
  const callsBeforeBurst = extractCalls;
  assert.equal(typeof observerCallback, 'function');
  for (let i = 0; i < 50; i++) observerCallback();
  assert.equal(extractCalls - callsBeforeBurst, 0, 'Streaming mutations must not trigger synchronous DOM extraction storm');
  await new Promise(r => setTimeout(r, 300));
  assert.equal(extractCalls - callsBeforeBurst, 1, 'Debounced observer should run a single baseline extraction after burst');

  // 3. Navigate SPA to conversation B whose long answer begins with the same short intro phrase
  historyObj.pushState({}, '', 'https://gemini.google.com/app/bbbbbbbbbbbb');
  turns = [
    { role: 'user', text: 'Dame una guía detallada de SQLite WAL' },
    {
      role: 'assistant',
      text: 'Claro, aquí tienes:\n\nEl modo Write-Ahead Logging (WAL) en SQLite permite lecturas concurrentes mientras se ejecuta una escritura sin bloquear a los lectores activos.'
    }
  ];
  const resB = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'bbbbbbbbbbbb' });
  assert.equal(resB.success, true, 'Long fresh Gemini answer sharing a short intro phrase must not trigger false STALE_DOM');
  assert.match(resB.data.messages[1].text, /Write-Ahead Logging/);
});
