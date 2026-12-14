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

test('Gemini new-chat promotion (/app -> /app/<id>) never poisons foreign DOM and active sidebar link acts as positive DOM identity signal', async () => {
  const listeners = [];
  let currentHref = 'https://gemini.google.com/app/oldchat1111';
  let activeSidebarHref = '/app/oldchat1111';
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
        if (sel.includes('aria-current="page"') && activeSidebarHref) {
          return { getAttribute: (k) => (k === 'href' ? activeSidebarHref : null) };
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

  // 1. Visit old chat A, then click "New chat" -> /app
  assert.equal((await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'oldchat1111' })).success, true);
  historyObj.pushState({}, '', 'https://gemini.google.com/app');
  activeSidebarHref = null;

  // 2. User starts a new conversation on /app; DOM renders its messages BEFORE Gemini calls replaceState to /app/newchat2222
  turns = [
    { role: 'user', text: 'Haz una comparativa de rendimiento de Gemini Advanced' },
    { role: 'assistant', text: 'Aquí tienes la comparativa detallada de rendimiento de Gemini Advanced.' }
  ];
  historyObj.replaceState({}, '', 'https://gemini.google.com/app/newchat2222');
  activeSidebarHref = '/app/newchat2222';

  // 3. Capturing the newly promoted conversation MUST succeed (never self-poisoning under __unknown__ or oldchat1111)
  const resPromoted = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'newchat2222' });
  assert.equal(resPromoted.success, true, 'New chat promoted from /app to /app/<id> must not fail with SOURCE_IDENTITY_STALE_DOM');
  assert.equal(resPromoted.data.source.conversationId, 'newchat2222');

  // 4. Sidebar mismatch: if sidebar still points to oldchat1111 while URL is newchat2222 -> MUST reject as STALE_DOM
  activeSidebarHref = '/app/oldchat1111';
  const resSidebarMismatch = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'newchat2222' });
  assert.equal(resSidebarMismatch.success, false, 'Mismatched active sidebar link must reject capture as STALE_DOM');
  assert.match(resSidebarMismatch.error, /STALE_DOM/);

  // 5. Leading sidebar link (already points to chat3333 while panel still shows turns from newchat2222) -> MUST NOT bypass foreign-turn check
  historyObj.pushState({}, '', 'https://gemini.google.com/app/chat3333');
  activeSidebarHref = '/app/chat3333';
  const resLeadingSidebar = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'chat3333' });
  assert.equal(resLeadingSidebar.success, false, 'Leading sidebar link matching target must not authorize stale turns from previous chat');
  assert.match(resLeadingSidebar.error, /STALE_DOM/);
});
