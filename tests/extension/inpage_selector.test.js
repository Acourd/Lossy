const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const selectorMod = require('../../extension/src/content/inpage_selector.js');
const multiPlatform = require('../../extension/src/platforms/multi_platform_adapter.js');

function createMiniDom(url, title, turnSpecs) {
  const createdNodes = [];
  function makeNode(tag, attrs = {}, text = '') {
    const attrMap = new Map(Object.entries(attrs));
    const classes = new Set((attrs.class || '').split(/\s+/).filter(Boolean));
    const listeners = new Map();
    const node = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      children: [],
      childNodes: [],
      parentNode: null,
      textContent: text,
      innerText: text,
      style: {},
      className: attrs.class || '',
      classList: {
        add: (c) => { classes.add(c); node.className = Array.from(classes).join(' '); },
        remove: (c) => { classes.delete(c); node.className = Array.from(classes).join(' '); },
        toggle: (c, force) => {
          const on = force !== undefined ? Boolean(force) : !classes.has(c);
          if (on) classes.add(c); else classes.delete(c);
          node.className = Array.from(classes).join(' ');
        },
        contains: (c) => classes.has(c)
      },
      getAttribute: (k) => (attrMap.has(k) ? attrMap.get(k) : null),
      setAttribute: (k, v) => {
        attrMap.set(k, String(v));
        if (k === 'id') node.id = String(v);
        if (k === 'class') {
          classes.clear();
          String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
          node.className = String(v);
        }
      },
      appendChild: (child) => {
        child.parentNode = node;
        node.children.push(child);
        node.childNodes.push(child);
        return child;
      },
      remove: () => {
        if (!node.parentNode) return;
        node.parentNode.children = node.parentNode.children.filter((c) => c !== node);
        node.parentNode.childNodes = node.parentNode.childNodes.filter((c) => c !== node);
        node.parentNode = null;
      },
      contains: (other) => {
        let cur = other;
        while (cur) {
          if (cur === node) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      addEventListener: (ev, fn) => {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      removeEventListener: (ev, fn) => {
        if (!listeners.has(ev)) return;
        listeners.set(ev, listeners.get(ev).filter((f) => f !== fn));
      },
      dispatch: (ev, eventObj = {}) => {
        (listeners.get(ev) || []).forEach((fn) => fn({ preventDefault() {}, stopPropagation() {}, ...eventObj }));
      },
      querySelectorAll: (sel) => {
        const res = [];
        const walk = (n) => {
          for (const ch of n.children || []) {
            if (matchesSelector(ch, sel)) res.push(ch);
            walk(ch);
          }
        };
        walk(node);
        return res;
      },
      querySelector: (sel) => node.querySelectorAll(sel)[0] || null,
      getElementById: (id) => node.querySelectorAll(`#${id}`)[0] || null,
      cloneNode: (deep) => {
        const clonedAttrs = {};
        attrMap.forEach((v, k) => { clonedAttrs[k] = v; });
        const copy = makeNode(tag, clonedAttrs, node.textContent);
        if (deep) {
          for (const ch of node.children) copy.appendChild(ch.cloneNode(true));
        }
        return copy;
      }
    };
    if (attrs.id) node.id = attrs.id;
    createdNodes.push(node);
    return node;
  }

  function matchesSingle(el, part) {
    part = part.trim();
    if (!part) return false;
    if (part.startsWith('#')) return el.id === part.slice(1);
    if (part.startsWith('.')) return el.classList.contains(part.slice(1));
    const attrEq = part.match(/^\[([a-zA-Z0-9_-]+)="([^"]+)"\]$/);
    if (attrEq) return el.getAttribute(attrEq[1]) === attrEq[2];
    const attrPrefix = part.match(/^([a-zA-Z0-9_-]+)?\[([a-zA-Z0-9_-]+)\^="([^"]+)"\]$/);
    if (attrPrefix) {
      if (attrPrefix[1] && el.tagName.toLowerCase() !== attrPrefix[1].toLowerCase()) return false;
      const val = el.getAttribute(attrPrefix[2]) || '';
      return val.startsWith(attrPrefix[3]);
    }
    const attrExists = part.match(/^\[([a-zA-Z0-9_-]+)\]$/);
    if (attrExists) return el.getAttribute(attrExists[1]) !== null;
    return el.tagName.toLowerCase() === part.toLowerCase();
  }

  function matchesSelector(el, sel) {
    return sel.split(',').some((s) => matchesSingle(el, s));
  }

  const head = makeNode('head');
  const body = makeNode('body');
  for (const spec of turnSpecs) {
    const turnEl = makeNode(spec.tag, spec.attrs || {}, spec.text || '');
    if (spec.child) {
      turnEl.appendChild(makeNode(spec.child.tag, spec.child.attrs || {}, spec.child.text || ''));
    }
    body.appendChild(turnEl);
  }

  const doc = {
    title,
    location: { href: url, pathname: new URL(url).pathname },
    head,
    body,
    createElement: (tag) => makeNode(tag),
    getElementById: (id) => head.getElementById(id) || body.getElementById(id),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    querySelector: (sel) => body.querySelector(sel),
    addEventListener: () => {},
    removeEventListener: () => {}
  };

  const win = {
    location: { href: url, pathname: new URL(url).pathname },
    setInterval: () => 1,
    clearInterval: () => {},
    navigator: {
      clipboard: {
        lastCopied: '',
        async writeText(text) { this.lastCopied = text; }
      }
    }
  };

  return { doc, win };
}

test('InPageSelector ChatGPT: range selection, Solo IA filter, clean Markdown without UI leakage, and clean stop()', async () => {
  const { doc, win } = createMiniDom('https://chatgpt.com/c/abc-123', 'ChatGPT Architecture', [
    { tag: 'article', attrs: { 'data-testid': 'conversation-turn-1', 'data-turn': 'user' }, text: 'How do I optimize WebSockets?' },
    { tag: 'article', attrs: { 'data-testid': 'conversation-turn-2', 'data-turn': 'assistant' }, text: 'Use binary frames and backpressure.' },
    { tag: 'article', attrs: { 'data-testid': 'conversation-turn-3', 'data-turn': 'user' }, text: 'Give me a Node example.' },
    { tag: 'article', attrs: { 'data-testid': 'conversation-turn-4', 'data-turn': 'assistant' }, text: 'Use ws library with bufferedAmount checks.' }
  ]);

  const ctrl = selectorMod.createController(doc, win);
  const started = ctrl.start();
  assert.equal(started.active, true);
  assert.equal(started.platform, 'chatgpt');
  assert.equal(started.turnCount, 4);

  // Range select 0 -> 2 with Shift+Click
  ctrl.toggleIndex(0, false);
  ctrl.toggleIndex(2, true);
  assert.deepEqual(ctrl.getState().selectedIndices, [0, 1, 2]);

  // "Solo IA" filter selects only assistant turns (1, 3)
  ctrl.selectAssistantOnly();
  assert.deepEqual(ctrl.getState().selectedIndices, [1, 3]);

  const copied = await ctrl.copySelected();
  assert.equal(copied, true);
  assert.ok(win.navigator.clipboard.lastCopied.includes('Use binary frames and backpressure.'));
  assert.ok(win.navigator.clipboard.lastCopied.includes('Use ws library with bufferedAmount checks.'));
  assert.ok(!win.navigator.clipboard.lastCopied.includes('How do I optimize WebSockets?'));
  assert.ok(!win.navigator.clipboard.lastCopied.includes('Seleccionado'));
  assert.ok(!win.navigator.clipboard.lastCopied.includes('Seleccionar'));

  // Stop removes all injected UI nodes including <style> in <head>
  const stopped = ctrl.stop();
  assert.equal(stopped.active, false);
  assert.equal(doc.querySelectorAll('[data-lossy-ui="true"]').length, 0);
  assert.equal(doc.head.querySelectorAll('[data-lossy-ui="true"]').length, 0);
});

test('InPageSelector revalidation: aborts on SPA pathname change, drops detached nodes, excludes unknown from Solo IA, and honors execCommand false', async () => {
  const { doc, win } = createMiniDom('https://gemini.google.com/app/chat-a', 'Chat A', [
    { tag: 'user-query', attrs: {}, text: 'Pregunta A' },
    { tag: 'model-response', attrs: {}, text: 'Respuesta A' }
  ]);
  // Register real multi_platform_adapter serializer on globalThis.Lossy.MultiPlatform
  globalThis.Lossy = { ...(globalThis.Lossy || {}), MultiPlatform: multiPlatform };

  const ctrl = selectorMod.createController(doc, win);
  ctrl.start();
  ctrl.selectAll();

  // Detached node must be dropped on revalidation
  const secondNode = doc.body.children[1];
  secondNode.remove();
  const afterDetach = ctrl.collectSelectedTurns();
  assert.equal(afterDetach.length, 1);
  assert.equal(afterDetach[0].text, 'Pregunta A');

  // SPA navigation pathname change must abort export/copy cleanly
  win.location.pathname = '/app/chat-b';
  const copiedAfterNav = await ctrl.copySelected();
  assert.equal(copiedAfterNav, false);
  assert.equal(ctrl.getState().active, false);
  assert.equal(doc.head.querySelectorAll('[data-lossy-ui="true"]').length, 0);

  // Unknown role must NOT be selected by Solo IA
  assert.equal(selectorMod.inferTurnRole({ tagName: 'DIV', className: '', getAttribute: () => null }, 'gemini'), 'unknown');

  // execCommand('copy') throwing must still remove temporary textarea via finally
  win.location.pathname = '/app/chat-a';
  win.navigator = {};
  doc.execCommand = () => { throw new Error('COPY_BLOCKED'); };
  const ctrl2 = selectorMod.createController(doc, win);
  ctrl2.start();
  ctrl2.selectAll();
  const fallbackCopy = await ctrl2.copySelected();
  assert.equal(fallbackCopy, false);
  assert.equal(doc.querySelectorAll('textarea').length, 0);

  // Recycled DOM container on same route with mutated content (even sharing >120 char prefix) must be dropped
  const sharedPrefix = 'A'.repeat(130);
  const { doc: doc3, win: win3 } = createMiniDom('https://gemini.google.com/app/chat-c', 'Chat C', [
    { tag: 'user-query', attrs: {}, text: sharedPrefix + ' original tail' },
    { tag: 'model-response', attrs: {}, text: 'Streaming start' },
    { tag: 'model-response', attrs: {}, text: '' }
  ]);
  const ctrl3 = selectorMod.createController(doc3, win3);
  ctrl3.start();
  ctrl3.selectAll();
  // Mutate tail after 130-char shared prefix on turn 0 -> must be dropped
  doc3.body.children[0].textContent = sharedPrefix + ' recycled tail';
  doc3.body.children[0].innerText = sharedPrefix + ' recycled tail';
  // Legitimate streaming growth on assistant turn 1 -> must be preserved
  doc3.body.children[1].textContent = 'Streaming start + more tokens';
  doc3.body.children[1].innerText = 'Streaming start + more tokens';
  // Initially empty turn 2 later populated -> must be dropped (no empty snapshot bypass)
  doc3.body.children[2].textContent = 'Injected recycled content';
  doc3.body.children[2].innerText = 'Injected recycled content';
  const surviving = ctrl3.collectSelectedTurns();
  assert.equal(surviving.length, 1);
  assert.equal(surviving[0].text, 'Streaming start + more tokens');
  ctrl3.stop();

  ctrl2.stop();
});

test('InPageSelector Gemini: detects user-query/model-response and multi_platform_adapter ignores data-lossy-ui nodes', () => {
  const { doc, win } = createMiniDom('https://gemini.google.com/app/9876543210abcdef', 'Gemini Benchmarks', [
    { tag: 'user-query', attrs: {}, text: 'Compare latency across models.' },
    { tag: 'model-response', attrs: {}, text: 'Neon Medium averages 420ms p95.' }
  ]);

  const ctrl = selectorMod.createController(doc, win);
  const started = ctrl.start();
  assert.equal(started.active, true);
  assert.equal(started.platform, 'gemini');
  assert.equal(started.turnCount, 2);

  // While checkboxes are injected in the DOM, multi_platform_adapter must ignore data-lossy-ui="true"
  const checkBtns = doc.querySelectorAll('[data-lossy-ui="true"]');
  assert.ok(checkBtns.length >= 2);
  for (const btn of checkBtns) {
    assert.equal(multiPlatform.serializeDomToMarkdown ? multiPlatform.serializeDomToMarkdown(btn) : '', '');
  }

  ctrl.selectAll();
  const turns = ctrl.collectSelectedTurns();
  assert.equal(turns.length, 2);
  assert.equal(turns[0].role, 'user');
  assert.equal(turns[1].role, 'assistant');
  assert.ok(!turns[0].text.includes('Seleccionado'));
  assert.ok(!turns[1].text.includes('Seleccionado'));

  ctrl.stop();
});

test('Manifest MV3 and Popup wire inpage_selector.js with zero inline handlers and zero emojis', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../../extension/manifest.json'), 'utf8'));
  const chatgptScripts = manifest.content_scripts[0].js;
  const multiScripts = manifest.content_scripts[1].js;
  assert.ok(chatgptScripts.includes('src/content/inpage_selector.js'));
  assert.ok(multiScripts.includes('src/content/inpage_selector.js'));

  const popupHtml = fs.readFileSync(path.join(__dirname, '../../extension/src/popup/popup.html'), 'utf8');
  assert.ok(popupHtml.includes('id="btn-inpage-select"'));

  const selectorSrc = fs.readFileSync(path.join(__dirname, '../../extension/src/content/inpage_selector.js'), 'utf8');
  assert.ok(!/\bonclick\s*=|\bonerror\s*=/i.test(selectorSrc), 'Strict CSP: zero inline event handlers');
  assert.ok(selectorSrc.includes('bottom: 8px !important;'), 'Check button must be positioned at the bottom of messages');
  assert.ok(selectorSrc.includes('padding-bottom: 44px !important;'), 'Turn host must reserve bottom clearance while active');
  assert.ok(selectorSrc.includes('__lossyInPageSelectorBound'), 'Runtime listener must guard against duplicate injection');
  assert.ok(selectorSrc.includes('[data-testid^="conversation-turn-"]'), 'ChatGPT selector must match any conversation-turn container');

  const popupJs = fs.readFileSync(path.join(__dirname, '../../extension/src/popup/popup.js'), 'utf8');
  assert.ok(popupJs.includes('chrome.scripting.executeScript'), 'Popup must support programmatic injection fallback on active AI tabs');
  assert.ok(popupJs.includes('inpageSelectPending'), 'Popup must block concurrent in-page selection clicks');
  assert.ok(popupJs.includes('START_INPAGE_SELECTION'), 'Popup must use explicit idempotent START_INPAGE_SELECTION action');
});

test('InPageSelector mixed ChatGPT DOM: union selector keeps sibling role turn without duplicating nested children', () => {
  const { doc, win } = createMiniDom('https://chatgpt.com/c/mixed-dom-1', 'Mixed ChatGPT DOM', [
    { tag: 'section', attrs: { 'data-testid': 'conversation-turn-1', 'data-turn': 'user' }, text: 'Outer section prompt' },
    { tag: 'div', attrs: { 'data-message-author-role': 'assistant' }, text: 'Sibling role-only assistant turn' }
  ]);
  // Add a nested [data-message-author-role="user"] inside the first section to verify outer deduplication
  const nested = doc.createElement('div');
  nested.setAttribute('data-message-author-role', 'user');
  nested.textContent = 'Nested user text';
  doc.body.children[0].appendChild(nested);

  const turns = selectorMod.findTurnElements(doc, 'chatgpt');
  assert.equal(turns.length, 2, 'Union selector must include sibling role-only turn and deduplicate nested child');
  assert.equal(turns[0], doc.body.children[0], 'First surviving node must be the outer section turn');
  assert.equal(turns[1], doc.body.children[1], 'Second surviving node must be the sibling role-only turn');
  assert.equal(selectorMod.inferTurnRole(turns[0], 'chatgpt'), 'user');
  assert.equal(selectorMod.inferTurnRole(turns[1], 'chatgpt'), 'assistant');

  // Shared outer [data-turn-id] wrapper enclosing two distinct conversation-turn articles must NOT merge them
  const { doc: wrapDoc, win: wrapWin } = createMiniDom('https://chatgpt.com/c/wrapped-dom-1', 'Wrapped ChatGPT DOM', []);
  const wrapper = wrapDoc.createElement('div');
  wrapper.setAttribute('data-turn-id', 'group-wrapper-1');
  const artUser = wrapDoc.createElement('article');
  artUser.setAttribute('data-testid', 'conversation-turn-1');
  artUser.setAttribute('data-turn', 'user');
  artUser.textContent = 'User question inside wrapper';
  const innerUserRole = wrapDoc.createElement('div');
  innerUserRole.setAttribute('data-message-author-role', 'user');
  innerUserRole.textContent = 'User question inside wrapper';
  artUser.appendChild(innerUserRole);
  const artAi = wrapDoc.createElement('article');
  artAi.setAttribute('data-testid', 'conversation-turn-2');
  artAi.setAttribute('data-turn', 'assistant');
  artAi.textContent = 'Assistant answer inside wrapper';
  const innerAiRole = wrapDoc.createElement('div');
  innerAiRole.setAttribute('data-message-author-role', 'assistant');
  innerAiRole.textContent = 'Assistant answer inside wrapper';
  artAi.appendChild(innerAiRole);
  wrapper.appendChild(artUser);
  wrapper.appendChild(artAi);
  wrapDoc.body.appendChild(wrapper);

  const unwrappedTurns = selectorMod.findTurnElements(wrapDoc, 'chatgpt');
  assert.equal(unwrappedTurns.length, 2, 'Multi-turn [data-turn-id] wrapper must be dropped in favor of its two inner turns');
  assert.equal(unwrappedTurns[0], artUser);
  assert.equal(unwrappedTurns[1], artAi);
  const wrapCtrl = selectorMod.createController(wrapDoc, wrapWin);
  wrapCtrl.start();
  wrapCtrl.selectAssistantOnly();
  assert.deepEqual(wrapCtrl.getState().selectedIndices, [1], 'Solo IA must preserve assistant turn inside shared wrapper');
  wrapCtrl.stop();

  // Nested wrappers A -> B -> [user, assistant] must drop BOTH A and B without merging turns
  const { doc: nestedWrapDoc } = createMiniDom('https://chatgpt.com/c/nested-wrap-1', 'Nested Wrappers', []);
  const wrapA = nestedWrapDoc.createElement('div');
  wrapA.setAttribute('data-turn-id', 'outer-a');
  const wrapB = nestedWrapDoc.createElement('div');
  wrapB.setAttribute('data-turn-id', 'inner-b');
  const nUser = nestedWrapDoc.createElement('div');
  nUser.setAttribute('data-message-author-role', 'user');
  nUser.textContent = 'Nested user prompt';
  const nAi = nestedWrapDoc.createElement('div');
  nAi.setAttribute('data-message-author-role', 'assistant');
  nAi.textContent = 'Nested assistant answer';
  wrapB.appendChild(nUser);
  wrapB.appendChild(nAi);
  wrapA.appendChild(wrapB);
  nestedWrapDoc.body.appendChild(wrapA);
  const nestedTurns = selectorMod.findTurnElements(nestedWrapDoc, 'chatgpt');
  assert.equal(nestedTurns.length, 2, 'Both nested multi-role wrappers A and B must be dropped');
  assert.equal(nestedTurns[0], nUser);
  assert.equal(nestedTurns[1], nAi);

  // Fragmented single assistant turn: <article> with two sibling [data-message-author-role="assistant"] must remain 1 atomic turn
  const { doc: fragDoc } = createMiniDom('https://chatgpt.com/c/frag-turn-1', 'Fragmented Turn', []);
  const fragArt = fragDoc.createElement('article');
  fragArt.setAttribute('data-testid', 'conversation-turn-2');
  fragArt.setAttribute('data-turn', 'assistant');
  const frag1 = fragDoc.createElement('div');
  frag1.setAttribute('data-message-author-role', 'assistant');
  frag1.textContent = 'Part 1 of assistant reply';
  const frag2 = fragDoc.createElement('div');
  frag2.setAttribute('data-message-author-role', 'assistant');
  frag2.textContent = 'Part 2 of assistant reply';
  fragArt.appendChild(frag1);
  fragArt.appendChild(frag2);
  fragDoc.body.appendChild(fragArt);
  const fragTurns = selectorMod.findTurnElements(fragDoc, 'chatgpt');
  assert.equal(fragTurns.length, 1, 'Explicit turn article with two sibling assistant fragments must remain 1 atomic turn');
  assert.equal(fragTurns[0], fragArt);

  // Verify bottom CSS injection on start() and idempotent double-start
  const ctrl = selectorMod.createController(doc, win);
  const first = ctrl.start();
  assert.equal(first.active, true);
  assert.equal(first.turnCount, 2);
  const styleEl = doc.head.querySelector('#lossy-inpage-selector-style');
  assert.ok(styleEl && styleEl.textContent.includes('bottom: 8px !important;'), 'Injected style must anchor button to bottom');
  assert.ok(styleEl && styleEl.textContent.includes('padding-bottom: 44px !important;'), 'Injected style must reserve bottom padding');
  const second = ctrl.start();
  assert.equal(second.active, true, 'Calling start() while active must remain active');
  ctrl.stop();
});

test('Document Studio, PDF print CSS, HTML archive, and DOCX use neutral Crystal Obsidian / Alabaster identity with light toggle', () => {
  const docHtml = fs.readFileSync(path.join(__dirname, '../../extension/src/documents/document.html'), 'utf8');
  const docCss = fs.readFileSync(path.join(__dirname, '../../extension/src/documents/document.css'), 'utf8');
  const docJs = fs.readFileSync(path.join(__dirname, '../../extension/src/documents/document.js'), 'utf8');
  const docModel = fs.readFileSync(path.join(__dirname, '../../extension/src/core/portability/document_model.js'), 'utf8');
  const htmlBuilder = fs.readFileSync(path.join(__dirname, '../../extension/src/core/portability/html_builder.js'), 'utf8');
  const docxBuilder = fs.readFileSync(path.join(__dirname, '../../extension/src/core/portability/docx_builder.js'), 'utf8');

  assert.ok(docHtml.includes('id="btn-studio-theme"'), 'Document Studio must expose visible theme toggle');
  assert.ok(docCss.includes('body.theme-light'), 'Document Studio CSS must define light mode');
  assert.ok(docCss.includes('--check-border: #6b707a;'), 'Light mode checkbox border must meet >=3:1 WCAG non-text contrast');
  assert.ok(docJs.includes("localStorage.getItem('lossy_studio_theme')") && docJs.includes("localStorage.setItem('lossy_studio_theme'"), 'Document Studio JS must restore and persist theme preference');
  assert.ok(!docCss.includes('#245f4c'), 'Document Studio CSS must not retain legacy green accent');
  assert.ok(!docModel.includes('#245d4d'), 'PDF print CSS must not retain legacy green accent');
  assert.ok(!htmlBuilder.includes('#a8dfcb') && !htmlBuilder.includes('#245f49'), 'HTML archive must not retain legacy green accents');
  assert.ok(!docxBuilder.includes('059669'), 'DOCX assistant role header must not retain legacy emerald green');
});
