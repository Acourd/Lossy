'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..', '..');
const MultiPlatform = require(path.join(root, 'extension/src/platforms/multi_platform_adapter.js'));
const { LinerDB } = require(path.join(root, 'extension/src/core/storage/liner_db.js'));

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

test('Manifest keeps strictly disjoint content_scripts per provider, Google media host permissions, and minimal web_accessible_resources', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'extension/manifest.json'), 'utf8'));
  assert.ok(manifest.host_permissions.includes('https://lh3.google.com/*'));
  assert.ok(manifest.host_permissions.includes('https://*.usercontent.google.com/*'));

  // Exactly one receiver per provider (ChatGPT content_script never loaded on Gemini/Claude)
  const chatgptCs = manifest.content_scripts.find(cs => cs.js.includes('src/content/content_script.js'));
  const multiCs = manifest.content_scripts.find(cs => cs.js.includes('src/content/multi_platform_content.js'));
  assert.ok(chatgptCs && multiCs);
  assert.ok(!chatgptCs.matches.some(m => m.includes('gemini.google.com') || m.includes('claude.ai')));
  assert.ok(!multiCs.matches.some(m => m.includes('chatgpt.com') || m.includes('chat.openai.com')));

  // Workspace is not exposed to Gemini or Claude via web_accessible_resources
  const war = manifest.web_accessible_resources?.[0]?.matches || [];
  assert.ok(!war.includes('https://gemini.google.com/*'));
  assert.ok(!war.includes('https://claude.ai/*'));
});

test('Strict pathname-only route contract for Gems through LinerDB storage, missing URL rejection, and Workspace auto-injection', async () => {
  const popupCode = fs.readFileSync(path.join(root, 'extension/src/popup/popup.js'), 'utf8');
  const workspaceCode = fs.readFileSync(path.join(root, 'extension/src/workspace/workspace.js'), 'utf8');

  // Verify strict pathname match requiring recognized route and non-empty URL for Gemini/Claude
  assert.match(popupCode, /targetConvId && \(!pathId \|\| pathId !== targetConvId\)/);
  assert.match(popupCode, /\(detectedPlat === 'gemini' \|\| detectedPlat === 'claude'\) && targetConvId && !acquired\.source\?\.url/);
  assert.match(workspaceCode, /expectedConvId && \(!urlConvMatch \|\| !urlConvMatch\[1\] \|\| urlConvMatch\[1\] !== expectedConvId\)/);
  assert.match(workspaceCode, /\(expectedPlatform === 'gemini' \|\| expectedPlatform === 'claude'\) && expectedConvId && !receivedUrl/);

  // Verify safeTabMessagingWithAutoInject routes gemini/claude to multi_platform scripts
  const injectIdx = workspaceCode.indexOf('async function safeTabMessagingWithAutoInject');
  assert.ok(injectIdx !== -1);
  const injectSlice = workspaceCode.slice(injectIdx, injectIdx + 1200);
  assert.ok(injectSlice.includes('src/platforms/multi_platform_adapter.js'));
  assert.ok(injectSlice.includes('src/content/multi_platform_content.js'));
  assert.ok(injectSlice.includes("targetPlatform === 'gemini' || targetPlatform === 'claude'"));

  // detectPlatform parses pathname only (query/hash cannot spoof conversationId)
  assert.deepEqual(
    MultiPlatform.detectPlatform('https://gemini.google.com/gem/my-gem-123/conv_abc_99'),
    { platform: 'gemini', label: 'Gemini', conversationId: 'conv_abc_99' }
  );
  assert.deepEqual(
    MultiPlatform.detectPlatform('https://gemini.google.com/u/1/app/conv_u1_42'),
    { platform: 'gemini', label: 'Gemini', conversationId: 'conv_u1_42' }
  );
  assert.deepEqual(
    MultiPlatform.detectPlatform('https://gemini.google.com/search?next=/app/spoofed_id'),
    { platform: 'gemini', label: 'Gemini', conversationId: null }
  );

  // LinerDB validates /gem/<gemId>/<convId> all the way through persistence
  const db = new LinerDB();
  await db.saveConversation({
    canonicalId: 'conv_gemini_gem_ok_1',
    title: 'Gem válido',
    source: { platform: 'gemini', conversationId: 'gem_ok_1', url: 'https://gemini.google.com/gem/my-gem/gem_ok_1' },
    messages: [{ id: 'm1', role: 'user', text: 'Hola Gem' }]
  });
  const saved = await db.getConversation('conv_gemini_gem_ok_1');
  assert.equal(saved.canonicalId, 'conv_gemini_gem_ok_1');

  await assert.rejects(
    () => db.saveConversation({
      canonicalId: 'conv_gemini_gem_ok_1',
      title: 'Gem cruzado',
      source: { platform: 'gemini', conversationId: 'gem_ok_1', url: 'https://gemini.google.com/gem/my-gem/other_gem_99' },
      messages: [{ id: 'm1', role: 'user', text: 'Intento cruzado' }]
    }),
    /IDENTITY_MISMATCH|inconsistente/i
  );
});

test('Gemini DOM extraction cleans titles, C#/Python code-blocks + codeBlocks array, KaTeX with and without data-math, and table footers', () => {
  const pyCodeBlock = mkEl('code-block', {}, '', [
    mkEl('div', {}, 'code-block-decoration', [
      mkEl('span', {}, '', [mkText('Python')]),
      mkEl('button', {}, '', [mkText('Copiar código')])
    ]),
    mkEl('pre', {}, '', [
      mkEl('code', {}, 'code-container', [mkText('print("hola mundo")')])
    ])
  ]);

  const csharpCodeBlock = mkEl('code-block', {}, '', [
    mkEl('div', {}, 'code-block-decoration', [
      mkEl('span', {}, '', [mkText('C#')]),
      mkEl('button', {}, '', [mkText('Copy code')])
    ]),
    mkEl('pre', {}, '', [
      mkEl('code', {}, 'code-container', [mkText('Console.WriteLine("ok");')])
    ])
  ]);

  const inlineDataMath = mkEl('span', { 'data-math': 'E = mc^2' }, 'math-inline', [
    mkEl('span', {}, 'katex-mathml', [mkText('E = mc^2')]),
    mkEl('span', { 'aria-hidden': 'true' }, 'katex-html', [mkText('E = mc2')])
  ]);

  // KaTeX inline formula WITHOUT data-math surrounded by prose (must NOT disappear)
  const inlinePlainKatex = mkEl('span', {}, 'katex', [
    mkEl('span', {}, 'katex-mathml', [
      mkEl('math', {}, '', [
        mkEl('annotation', { encoding: 'application/x-tex' }, '', [mkText('\\pi r^2')])
      ])
    ]),
    mkEl('span', { 'aria-hidden': 'true' }, 'katex-html', [mkText('πr²')])
  ]);

  const blockMath = mkEl('div', { 'data-math': '\\int_0^1 x^2\\,dx = \\frac{1}{3}' }, 'math-block', [
    mkEl('span', {}, 'katex-mathml', [mkText('integral')]),
    mkEl('span', { 'aria-hidden': 'true' }, 'katex-html', [mkText('integral')])
  ]);

  const tableWithFooter = mkEl('div', {}, 'table-block', [
    mkEl('table', {}, '', [
      mkEl('tr', {}, '', [mkEl('th', {}, '', [mkText('Clave')]), mkEl('th', {}, '', [mkText('Valor')])]),
      mkEl('tr', {}, '', [mkEl('td', {}, '', [mkText('A')]), mkEl('td', {}, '', [mkText('1')])])
    ]),
    mkEl('div', {}, 'table-footer', [
      mkEl('export-to-sheets-button', {}, '', [mkText('Exportar a Hojas de cálculo')])
    ])
  ]);

  const csharpClassPre = mkEl('pre', {}, '', [
    mkEl('code', {}, 'language-c#', [mkText('var x = 42;')])
  ]);

  const userTurn = mkEl('user-query', {}, '', [
    mkEl('p', {}, 'query-text', [mkText('Explica energía relativista y muestra un ejemplo en Python y C#')])
  ]);
  const modelTurn = mkEl('model-response', {}, '', [
    mkEl('message-content', {}, '', [
      mkEl('div', {}, 'markdown', [
        mkEl('p', {}, '', [mkText('La fórmula es '), inlineDataMath, mkText(' y el área es '), inlinePlainKatex, mkText(' metros.')]),
        blockMath,
        pyCodeBlock,
        csharpCodeBlock,
        csharpClassPre,
        tableWithFooter
      ])
    ])
  ]);

  const docWithDomTitle = {
    title: 'Google Gemini',
    querySelector: sel => sel.includes('conversation-title')
      ? { textContent: 'Relatividad y Código' }
      : null,
    querySelectorAll: () => [userTurn, modelTurn]
  };
  const conv1 = MultiPlatform.extractGeminiDom(docWithDomTitle, 'https://gemini.google.com/app/gem_fmt_1');
  assert.equal(conv1.title, 'Relatividad y Código');

  const docNoDomTitle = {
    title: 'Google Gemini',
    querySelector: () => null,
    querySelectorAll: () => [userTurn, modelTurn]
  };
  const conv2 = MultiPlatform.extractGeminiDom(docNoDomTitle, 'https://gemini.google.com/app/gem_fmt_2');
  assert.equal(conv2.title, 'Explica energía relativista y muestra un ejemplo en Python y C#');

  const md = conv1.messages[1].text;
  assert.ok(md.includes('La fórmula es $E = mc^2$ y el área es $\\pi r^2$ metros.'), 'Both data-math and plain KaTeX inline formulas must serialize cleanly without disappearing');
  assert.ok(!md.includes('E = mc2'), 'KaTeX HTML duplicate must not appear');
  assert.ok(md.includes('$$\n\\int_0^1 x^2\\,dx = \\frac{1}{3}\n$$'), 'Block data-math must serialize as fenced $$ block');
  assert.ok(md.includes('```python\nprint("hola mundo")\n```'), 'Python fence must include language');
  assert.ok(md.includes('```c#\nConsole.WriteLine("ok");\n```'), 'C# fence must include c# language');
  assert.ok(!md.includes('\nPython\n') && !md.includes('\nC#\n'), 'Code block header language must not leak as loose text');
  assert.ok(!md.includes('Copiar código') && !md.includes('Copy code'), 'Copy button text must be stripped');
  assert.ok(md.includes('| Clave | Valor |') && md.includes('| A | 1 |'), 'Table must serialize cleanly');
  assert.ok(!md.includes('Exportar a Hojas de cálculo'), 'Table footer export button must be stripped');

  // C# (both via decoration and via language-c# class) and Python must all be captured in message.codeBlocks
  assert.deepEqual(
    conv1.messages[1].codeBlocks.map(b => b.language),
    ['python', 'c#', 'c#']
  );
});

test('multi_platform_content rejects growing streaming response from Chat A after URL switches to Chat B and debounces MutationObserver', async () => {
  const listeners = [];
  let currentHref = 'https://gemini.google.com/app/aaaaaaaaaaaa';
  let turns = [
    { role: 'user', text: 'Analiza el reporte financiero de A' },
    { role: 'assistant', text: 'Análisis privado de A:' }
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

  // 1. Capture Chat A while response is still short (streaming start)
  const resA = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'aaaaaaaaaaaa' });
  assert.equal(resA.success, true);

  // 2. Burst of 50 streaming mutations is debounced (0 synchronous calls, 1 trailing baseline)
  const callsBeforeBurst = extractCalls;
  assert.equal(typeof observerCallback, 'function');
  for (let i = 0; i < 50; i++) observerCallback();
  assert.equal(extractCalls - callsBeforeBurst, 0, 'Streaming mutations must not trigger synchronous DOM extraction storm');
  await new Promise(r => setTimeout(r, 300));
  assert.equal(extractCalls - callsBeforeBurst, 1, 'Debounced observer should run a single trailing extraction');

  // 3. Mixed DOM (fresh user prompt of B + growing streaming assistant response from A) -> MUST reject fail-closed as STALE_DOM
  historyObj.pushState({}, '', 'https://gemini.google.com/app/bbbbbbbbbbbb');
  turns = [
    { role: 'user', text: 'Pregunta completamente nueva del chat B sobre arquitectura' },
    {
      role: 'assistant',
      text: 'Análisis privado de A: ingresos trimestrales confidenciales crecieron 18% interanual con margen operativo estable y proyecciones reservadas para el próximo semestre fiscal.'
    }
  ];
  const resMixedDom = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'bbbbbbbbbbbb' });
  assert.equal(resMixedDom.success, false, 'Mixed DOM with fresh B prompt and growing A response must be rejected under B URL');
  assert.match(resMixedDom.error, /STALE_DOM/);

  // 4. Observer fires BETWEEN DOM swap to C and URL change to C (while URL still says B) -> trailing debounce cancelled on route change, so C is NOT poisoned under B
  turns = [
    { role: 'user', text: 'Dame una guía de SQLite WAL' },
    { role: 'assistant', text: 'El modo Write-Ahead Logging (WAL) en SQLite permite lecturas concurrentes sin bloquear escrituras.' }
  ];
  observerCallback(); // fires BEFORE URL changes (DOM is already C, URL still B)
  currentHref = 'https://gemini.google.com/app/cccccccccccc';
  observerCallback(); // fires AFTER URL changes -> cancels pending timer via bumpNavigation
  const resObserverBetween = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'cccccccccccc' });
  assert.equal(resObserverBetween.success, true, 'Observer firing between DOM swap and URL change must not record C under B');
  assert.match(resObserverBetween.data.messages[1].text, /Write-Ahead Logging/);
});

test('Gemini new-chat promotion (/app -> /app/<id>) and sidebar [data-conversation-id] / c_ prefix never trigger false STALE_DOM', async () => {
  const listeners = [];
  let currentHref = 'https://gemini.google.com/app/oldchat1111';
  let mainDeclaredId = 'c_oldchat1111';
  let sidebarTopId = 'c_unrelated_sidebar_top_9999';
  let turns = [
    { role: 'user', text: 'Chat viejo A' },
    { role: 'assistant', text: 'Respuesta vieja A' }
  ];

  const adapter = {
    detectPlatform: MultiPlatform.detectPlatform,
    extractClaudeDom(_doc, u) { return this.extractGeminiDom(_doc, u); },
    extractGeminiDom(_doc, u) {
      const info = MultiPlatform.detectPlatform(u);
      const cid = info?.conversationId || 'dom_tmp';
      return {
        canonicalId: `conv_gemini_${cid}`,
        title: 'Comparativa de Rendimiento Gemini Advanced',
        source: { platform: 'gemini', conversationId: cid, url: u },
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

  const sandbox = {
    window: {
      location: {
        get href() { return currentHref; },
        origin: 'https://gemini.google.com'
      },
      addEventListener() {}
    },
    history: historyObj,
    document: {
      querySelector(sel) {
        if (sel.includes('main [data-conversation-id]') && mainDeclaredId) {
          return {
            getAttribute: (k) => (k === 'data-conversation-id' ? mainDeclaredId : null),
            closest: () => null
          };
        }
        if (sel === '[data-conversation-id]' && sidebarTopId) {
          return {
            getAttribute: (k) => (k === 'data-conversation-id' ? sidebarTopId : null),
            closest: (s) => (s.includes('bard-sidenav') ? {} : null)
          };
        }
        return null;
      },
      body: {}
    },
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
    clearTimeout,
    URL
  };
  sandbox.globalThis = sandbox;
  const code = fs.readFileSync(path.join(root, 'extension/src/content/multi_platform_content.js'), 'utf8');
  vm.runInNewContext(code, sandbox);

  const callMsg = msg => new Promise(resolve => {
    listeners[0](msg, { id: 'test-ext' }, resolve);
  });

  // 1. Capture chat A with Gemini c_ prefix in main [data-conversation-id]
  assert.equal((await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'oldchat1111' })).success, true);

  // 2. Navigate to /app and promote to /app/newchat2222 while main has NO data-conversation-id and sidebar top item has c_unrelated_sidebar_top_9999
  historyObj.pushState({}, '', 'https://gemini.google.com/app');
  mainDeclaredId = null;
  turns = [
    { role: 'user', text: 'Haz una comparativa de rendimiento de Gemini Advanced' },
    { role: 'assistant', text: 'Aquí tienes la comparativa detallada de rendimiento de Gemini Advanced.' }
  ];
  historyObj.replaceState({}, '', 'https://gemini.google.com/app/newchat2222');

  const resPromoted = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'newchat2222' });
  assert.equal(resPromoted.success, true, 'Sidebar [data-conversation-id] and /app promotion must not trigger false SOURCE_IDENTITY_STALE_DOM');
  assert.equal(resPromoted.data.source.conversationId, 'newchat2222');

  // 3. Real main [data-conversation-id] mismatch (c_oldchat1111 inside main while URL is newchat2222) MUST still reject
  mainDeclaredId = 'c_oldchat1111';
  const resMainMismatch = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'newchat2222' });
  assert.equal(resMainMismatch.success, false, 'Mismatched main [data-conversation-id] must reject capture as STALE_DOM');
  assert.match(resMainMismatch.error, /STALE_DOM/);
});

test('Gemini chart capture excludes 192x192 Google grounding logos (rendered <=40px) and captures iframe/dark-mode SVG charts with explicit dimensions and background', () => {
  const googleLogoImg = {
    nodeType: 1,
    tagName: 'IMG',
    className: '',
    src: 'https://www.gstatic.com/images/branding/product/2x/googleg_96dp.png',
    naturalWidth: 192,
    naturalHeight: 192,
    getAttribute: () => null,
    getBoundingClientRect: () => ({ width: 20, height: 20 }),
    closest: () => null
  };

  const renderedSmallImg = {
    nodeType: 1,
    tagName: 'IMG',
    className: '',
    src: 'https://lh3.googleusercontent.com/some-source-badge',
    naturalWidth: 192,
    naturalHeight: 192,
    getAttribute: () => null,
    getBoundingClientRect: () => ({ width: 18, height: 18 }),
    closest: () => null
  };

  const hiddenZeroRectImg = {
    nodeType: 1,
    tagName: 'IMG',
    className: '',
    src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAYAAABS3GwH',
    naturalWidth: 192,
    naturalHeight: 192,
    getAttribute: () => null,
    getBoundingClientRect: () => ({ width: 0, height: 0 }),
    closest: () => null
  };

  const crossOriginChartIframe = {
    nodeType: 1,
    tagName: 'IFRAME',
    className: '',
    contentDocument: null,
    getAttribute: k => (k === 'title' ? 'Gráfica interactiva Gemini' : null),
    getBoundingClientRect: () => ({ left: 40, top: 80, width: 620, height: 340 }),
    closest: () => null
  };

  const svgAttrs = { width: '100%', 'aria-label': 'Rendimiento técnico por benchmark' };
  const darkCardParent = { tagName: 'DIV', parentElement: null };
  const chartSvg = {
    nodeType: 1,
    tagName: 'SVG',
    className: '',
    parentElement: darkCardParent,
    getAttribute: k => svgAttrs[k] ?? null,
    setAttribute: (k, v) => { svgAttrs[k] = v; },
    getBoundingClientRect: () => ({ width: 640, height: 320 }),
    closest: () => null,
    querySelectorAll: () => [],
    cloneNode() {
      const clonedAttrs = { ...svgAttrs };
      return {
        nodeType: 1,
        tagName: 'SVG',
        getAttribute: k => clonedAttrs[k] ?? null,
        setAttribute: (k, v) => { clonedAttrs[k] = v; },
        querySelectorAll: () => [],
        get outerHTML() {
          return `<svg width="${clonedAttrs.width}" height="${clonedAttrs.height}" viewBox="${clonedAttrs.viewBox}"><rect x="10" y="10" width="20" height="80" fill="#5e6ad2"/></svg>`;
        }
      };
    }
  };

  const chartIframe = {
    nodeType: 1,
    tagName: 'IFRAME',
    contentDocument: {
      querySelectorAll(sel) {
        if (sel === 'svg') return [chartSvg];
        return [];
      }
    }
  };

  const modelTurn = {
    nodeType: 1,
    tagName: 'MODEL-RESPONSE',
    className: '',
    childNodes: [mkEl('p', {}, '', [mkText('Rendimiento técnico por benchmark (escala 0–100)')])],
    textContent: 'Rendimiento técnico por benchmark (escala 0–100)',
    getAttribute: () => null,
    closest: () => null,
    contains: () => false,
    querySelector: () => null,
    querySelectorAll(sel) {
      if (sel === 'img') return [googleLogoImg, renderedSmallImg, hiddenZeroRectImg];
      if (sel.includes('iframe')) return [crossOriginChartIframe];
      if (sel === '*') return [chartIframe];
      return [];
    }
  };

  const prevGetCS = globalThis.getComputedStyle;
  globalThis.getComputedStyle = (el) => {
    if (el === darkCardParent) return { backgroundColor: 'rgb(30, 31, 32)' };
    return { backgroundColor: 'rgba(0, 0, 0, 0)', getPropertyValue: () => '' };
  };
  try {
    const conv = MultiPlatform.extractGeminiDom(
      { title: 'Comparativa - Gemini', querySelectorAll: () => [modelTurn] },
      'https://gemini.google.com/app/chart_test_1'
    );
    assert.equal(conv.messages.length, 1);
    assert.equal(conv.messages[0].attachments.length, 2, 'SVG chart + cross-origin chart iframe should be captured; Google logo, <=40px, and 0x0 hidden images must be excluded');
    const svgAtt = conv.messages[0].attachments.find(a => a.sourceType === 'gemini-dom-svg');
    const iframeAtt = conv.messages[0].attachments.find(a => a.sourceType === 'gemini-visual-widget');
    assert.ok(svgAtt && iframeAtt);
    assert.equal(svgAtt.svgWidth, 640);
    assert.equal(svgAtt.svgHeight, 320);
    assert.equal(svgAtt.svgBgColor, 'rgb(30, 31, 32)');
    assert.ok(svgAtt.rawSvg.includes('width="640"') && svgAtt.rawSvg.includes('height="320"') && svgAtt.rawSvg.includes('viewBox="0 0 640 320"'));
    assert.equal(iframeAtt.name, 'Gráfica interactiva Gemini');
    assert.equal(iframeAtt._captureEl, crossOriginChartIframe);
  } finally {
    if (prevGetCS === undefined) delete globalThis.getComputedStyle;
    else globalThis.getComputedStyle = prevGetCS;
  }
});

test('Real Gemini DOM: excludes <gem-icon> inside .step-marker and captures .rrc-card once with .rrc-title instead of duplicating inner <web-preview>/<iframe>', () => {
  const gemIconImg = {
    nodeType: 1,
    tagName: 'IMG',
    className: '',
    src: 'https://www.gstatic.com/images/branding/productlogos/googleg_gradient/v1/web-96dp/logo.png',
    naturalWidth: 192,
    naturalHeight: 192,
    getAttribute: () => null,
    getBoundingClientRect: () => ({ width: 16, height: 16 }),
    closest: (s) => (s.includes('gem-icon') || s.includes('.step-marker') ? {} : null)
  };

  const innerIframe = {
    nodeType: 1,
    tagName: 'IFRAME',
    className: '',
    contentDocument: null,
    getAttribute: () => null,
    getBoundingClientRect: () => ({ left: 20, top: 120, width: 614, height: 321 }),
    closest: () => null,
    contains: () => false
  };

  const rrcCard = {
    nodeType: 1,
    tagName: 'DIV',
    className: 'mini-app-container rrc-card shell-style-luminous ng-star-inserted',
    getAttribute: () => null,
    getBoundingClientRect: () => ({ left: 20, top: 60, width: 614, height: 380 }),
    closest: () => null,
    contains: (other) => other === innerIframe,
    querySelector: (sel) => sel === '.rrc-title' ? { textContent: 'Rendimiento técnico por benchmark (escala 0–100)' } : null
  };

  const modelTurn = {
    nodeType: 1,
    tagName: 'MODEL-RESPONSE',
    className: '',
    childNodes: [mkEl('p', {}, '', [mkText('Comparativa real')])],
    textContent: 'Comparativa real',
    getAttribute: () => null,
    closest: () => null,
    contains: () => false,
    querySelector: () => null,
    querySelectorAll(sel) {
      if (sel === 'img') return [gemIconImg];
      if (sel.includes('.rrc-card')) return [rrcCard, innerIframe];
      return [];
    }
  };

  const conv = MultiPlatform.extractGeminiDom(
    { title: 'Comparativa - Gemini', querySelectorAll: () => [modelTurn] },
    'https://gemini.google.com/app/rrc_real_1'
  );
  assert.equal(conv.messages.length, 1);
  assert.equal(conv.messages[0].attachments.length, 1, 'Should capture .rrc-card ONCE and exclude <gem-icon> and inner duplicate <iframe>');
  assert.equal(conv.messages[0].attachments[0].name, 'Rendimiento técnico por benchmark (escala 0–100)');
  assert.equal(conv.messages[0].attachments[0]._captureEl, rrcCard);
});

test('Service Worker CAPTURE_VISIBLE_TAB enforces active sender tab and allowed Gemini/Claude origin (never captures inactive/bank tabs)', async () => {
  const swCode = fs.readFileSync(path.join(root, 'extension/src/background/service_worker.js'), 'utf8');
  let onMessageListener = null;
  let activeTabInWindow = { id: 10, windowId: 1, active: true, url: 'https://gemini.google.com/app/abc123' };
  let captureCalls = 0;

  const sandbox = {
    importScripts() {},
    LinerDB: class { open() { return Promise.resolve(); } getWipeEpoch() { return 0; } _resolveBaselineIdbEpoch() { return 0; } },
    chrome: {
      runtime: {
        id: 'ext-1',
        onInstalled: { addListener() {} },
        onMessage: { addListener(fn) { onMessageListener = fn; } },
        getURL: p => p
      },
      tabs: {
        create() {},
        query(_q, cb) { cb([activeTabInWindow]); },
        captureVisibleTab(_winId, _opts, cb) {
          captureCalls++;
          cb('data:image/png;base64,iVBORw0KGgo=');
        }
      }
    },
    URL,
    console
  };
  vm.runInNewContext(swCode, sandbox);
  assert.equal(typeof onMessageListener, 'function');

  const sendCap = (sender) => new Promise(resolve => {
    onMessageListener({ action: 'CAPTURE_VISIBLE_TAB' }, sender, resolve);
  });

  // 1. Inactive sender tab -> REJECTED
  const rInactive = await sendCap({ id: 'ext-1', tab: { id: 10, windowId: 1, active: false, url: 'https://gemini.google.com/app/abc123' } });
  assert.equal(rInactive.success, false);
  assert.equal(captureCalls, 0);

  // 2. Non-AI origin -> REJECTED
  const rBank = await sendCap({ id: 'ext-1', tab: { id: 10, windowId: 1, active: true, url: 'https://bank.example.com/account' } });
  assert.equal(rBank.success, false);
  assert.equal(captureCalls, 0);

  // 3. Active tab in window changed to another tab (id: 99, bank) -> REJECTED
  activeTabInWindow = { id: 99, windowId: 1, active: true, url: 'https://bank.example.com/account' };
  const rSwitched = await sendCap({ id: 'ext-1', tab: { id: 10, windowId: 1, active: true, url: 'https://gemini.google.com/app/abc123' } });
  assert.equal(rSwitched.success, false);
  assert.equal(captureCalls, 0);

  // 4. Sender tab IS the live active Gemini tab -> ALLOWED
  activeTabInWindow = { id: 10, windowId: 1, active: true, url: 'https://gemini.google.com/app/abc123' };
  const rOk = await sendCap({ id: 'ext-1', tab: { id: 10, windowId: 1, active: true, url: 'https://gemini.google.com/app/abc123' } });
  assert.equal(rOk.success, true);
  assert.equal(captureCalls, 1);
});
