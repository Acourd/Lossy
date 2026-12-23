'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');

function makeArrayBuffer(bytes) {
  const b = Buffer.from(bytes);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

test('service_worker FETCH_IMAGE_DATA_URI strictly validates 8-byte PNG and ISO-BMFF AVIF magic bytes', async () => {
  const swPath = path.join(ROOT, 'extension/src/background/service_worker.js');
  const code = fs.readFileSync(swPath, 'utf8');
  let onMessageHandler = null;

  const fixtures = {
    'fake-html': { ct: 'image/png', bytes: Buffer.from('<html><body>Not an image</body></html>') },
    'png-4byte': { ct: 'image/png', bytes: [0x89, 0x50, 0x4E, 0x47] },
    'png-8byte': { ct: 'image/png', bytes: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0] },
    'avif-mif1-only': {
      ct: 'image/avif',
      bytes: [
        0, 0, 0, 0x14, // boxSize = 20
        0x66, 0x74, 0x79, 0x70, // 'ftyp'
        0x6D, 0x69, 0x66, 0x31, // major = 'mif1'
        0, 0, 0, 0,             // minor_version
        0x6D, 0x69, 0x61, 0x66  // compatible = 'miaf' (no avif/avis)
      ]
    },
    'avif-mif1-compat': {
      ct: 'image/avif',
      bytes: [
        0, 0, 0, 0x18, // boxSize = 24
        0x66, 0x74, 0x79, 0x70, // 'ftyp'
        0x6D, 0x69, 0x66, 0x31, // major = 'mif1'
        0, 0, 0, 0,             // minor_version
        0x6D, 0x69, 0x61, 0x66, // compatible = 'miaf'
        0x61, 0x76, 0x69, 0x66  // compatible = 'avif'
      ]
    },
    'avif-direct': {
      ct: 'image/avif',
      bytes: [
        0, 0, 0, 0x10,
        0x66, 0x74, 0x79, 0x70,
        0x61, 0x76, 0x69, 0x66,
        0, 0, 0, 0
      ]
    },
    'heic-rejected': {
      ct: 'image/avif',
      bytes: [
        0, 0, 0, 0x14,
        0x66, 0x74, 0x79, 0x70,
        0x68, 0x65, 0x69, 0x63,
        0, 0, 0, 0,
        0x6D, 0x69, 0x66, 0x31
      ]
    },
    'bad-box-size': {
      ct: 'image/avif',
      bytes: [
        0, 0, 0, 0x40, // claims 64 bytes, only 16 present
        0x66, 0x74, 0x79, 0x70,
        0x61, 0x76, 0x69, 0x66,
        0, 0, 0, 0
      ]
    }
  };

  const sandbox = {
    importScripts: () => {},
    LinerDB: class { open() { return Promise.resolve(); } getWipeEpoch() { return 0; } _resolveBaselineIdbEpoch() { return 0; } },
    chrome: {
      runtime: {
        id: 'ext-id-123',
        onInstalled: { addListener: () => {} },
        onMessage: { addListener: (fn) => { onMessageHandler = fn; } }
      }
    },
    URL,
    AbortController,
    setTimeout,
    clearTimeout,
    Uint8Array,
    btoa: (str) => Buffer.from(str, 'binary').toString('base64'),
    fetch: async (url) => {
      const key = Object.keys(fixtures).find((k) => url.includes(k));
      const f = fixtures[key];
      return {
        ok: true,
        headers: { get: () => f.ct },
        arrayBuffer: async () => makeArrayBuffer(f.bytes)
      };
    },
    console
  };

  vm.runInNewContext(code, sandbox);
  const call = (name) => new Promise((resolve) => {
    onMessageHandler({ action: 'FETCH_IMAGE_DATA_URI', url: `https://lh3.google.com/${name}` }, { id: 'ext-id-123' }, resolve);
  });

  assert.equal((await call('fake-html')).success, false);
  assert.equal((await call('png-4byte')).success, false, '4-byte truncated PNG must be rejected');
  assert.equal((await call('avif-mif1-only')).success, false, 'generic mif1 without avif/avis compatible brand must be rejected');
  assert.equal((await call('heic-rejected')).success, false, 'HEIC must be rejected as AVIF');
  assert.equal((await call('bad-box-size')).success, false, 'truncated ftyp boxSize must be rejected');

  const pngOk = await call('png-8byte');
  assert.equal(pngOk.success, true);
  assert.equal(pngOk.mimeType, 'image/png');

  const avifCompatOk = await call('avif-mif1-compat');
  assert.equal(avifCompatOk.success, true);
  assert.equal(avifCompatOk.mimeType, 'image/avif');

  const avifDirectOk = await call('avif-direct');
  assert.equal(avifDirectOk.success, true);
  assert.equal(avifDirectOk.mimeType, 'image/avif');
});

test('service_worker CAPTURE_VISIBLE_TAB rejects same-tab URL drift before or after capture', async () => {
  const swPath = path.join(ROOT, 'extension/src/background/service_worker.js');
  const code = fs.readFileSync(swPath, 'utf8');
  let onMessageHandler = null;
  let queryCalls = 0;
  let preUrl = 'https://gemini.google.com/app/chat-a';
  let postUrl = 'https://gemini.google.com/app/chat-a';

  const sandbox = {
    importScripts: () => {},
    LinerDB: class { open() { return Promise.resolve(); } getWipeEpoch() { return 0; } _resolveBaselineIdbEpoch() { return 0; } },
    chrome: {
      runtime: {
        id: 'ext-id-123',
        onInstalled: { addListener: () => {} },
        onMessage: { addListener: (fn) => { onMessageHandler = fn; } }
      },
      tabs: {
        query: (_q, cb) => {
          queryCalls++;
          cb([{ id: 7, windowId: 1, active: true, url: queryCalls % 2 === 1 ? preUrl : postUrl }]);
        },
        captureVisibleTab: (_w, _o, cb) => cb('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==')
      }
    },
    URL,
    console
  };

  vm.runInNewContext(code, sandbox);

  // Post-capture in-tab navigation chat-a -> chat-b MUST be rejected
  queryCalls = 0;
  preUrl = 'https://gemini.google.com/app/chat-a';
  postUrl = 'https://gemini.google.com/app/chat-b';
  const driftRes = await new Promise((resolve) => {
    onMessageHandler(
      { action: 'CAPTURE_VISIBLE_TAB', expectedUrl: 'https://gemini.google.com/app/chat-a' },
      { id: 'ext-id-123', tab: { id: 7, windowId: 1, active: true, url: 'https://gemini.google.com/app/chat-a' } },
      resolve
    );
  });
  assert.equal(driftRes.success, false);

  // Mismatched expectedUrl vs senderTab.url MUST be rejected
  const mismatchRes = await new Promise((resolve) => {
    onMessageHandler(
      { action: 'CAPTURE_VISIBLE_TAB', expectedUrl: 'https://gemini.google.com/app/other' },
      { id: 'ext-id-123', tab: { id: 7, windowId: 1, active: true, url: 'https://gemini.google.com/app/chat-a' } },
      resolve
    );
  });
  assert.equal(mismatchRes.success, false);

  // Exact same tab ID + URL before and after capture MUST succeed with capturedUrl bound
  queryCalls = 0;
  preUrl = 'https://gemini.google.com/app/chat-a';
  postUrl = 'https://gemini.google.com/app/chat-a';
  const okRes = await new Promise((resolve) => {
    onMessageHandler(
      { action: 'CAPTURE_VISIBLE_TAB', expectedUrl: 'https://gemini.google.com/app/chat-a' },
      { id: 'ext-id-123', tab: { id: 7, windowId: 1, active: true, url: 'https://gemini.google.com/app/chat-a' } },
      resolve
    );
  });
  assert.equal(okRes.success, true);
  assert.equal(okRes.capturedUrl, 'https://gemini.google.com/app/chat-a');
  assert.equal(okRes.tabId, 7);
});

test('inpage_selector rejects messages from foreign sender.id', () => {
  const selPath = path.join(ROOT, 'extension/src/content/inpage_selector.js');
  const code = fs.readFileSync(selPath, 'utf8');
  let onMessageHandler = null;

  const sandbox = {
    window: { location: { href: 'https://chatgpt.com/c/123', pathname: '/c/123' }, setInterval: () => 1, clearInterval: () => {} },
    document: { querySelectorAll: () => [], addEventListener: () => {}, removeEventListener: () => {}, getElementById: () => null },
    chrome: {
      runtime: {
        id: 'ext-id-123',
        onMessage: { addListener: (fn) => { onMessageHandler = fn; } }
      }
    },
    setTimeout,
    clearTimeout
  };
  sandbox.globalThis = sandbox;

  vm.runInNewContext(code, sandbox);
  assert.equal(typeof onMessageHandler, 'function');

  let foreignCalled = false;
  const foreignRet = onMessageHandler(
    { action: 'GET_INPAGE_SELECTION_STATE' },
    { id: 'foreign-ext' },
    () => { foreignCalled = true; }
  );
  assert.equal(foreignRet, false);
  assert.equal(foreignCalled, false);

  let validResponse = null;
  onMessageHandler(
    { action: 'GET_INPAGE_SELECTION_STATE' },
    { id: 'ext-id-123' },
    (res) => { validResponse = res; }
  );
  assert.equal(validResponse?.ok, true);
});

test('docx_builder skips 0-byte malformed base64 media and ZIP really has no word/media/ entries', () => {
  const docxPath = path.join(ROOT, 'extension/src/core/portability/docx_builder.js');
  const code = fs.readFileSync(docxPath, 'utf8');
  const zipBuilder = require(path.join(ROOT, 'extension/src/core/portability/zip_builder.js'));
  const chatgptWidgets = require(path.join(ROOT, 'extension/src/core/chatgpt_widgets.js'));

  const sandbox = {
    Lossy: { ZipBuilder: zipBuilder, ChatGPTWidgets: chatgptWidgets },
    atob: (str) => {
      if (/[^A-Za-z0-9+/=]/.test(str)) throw new Error('InvalidCharacterError');
      return Buffer.from(str, 'base64').toString('binary');
    },
    Uint8Array,
    TextEncoder,
    TextDecoder
  };
  sandbox.globalThis = sandbox;

  vm.runInNewContext(code, sandbox);
  const DocxBuilder = sandbox.Lossy.DocxBuilder;
  assert.equal(typeof zipBuilder.inspect, 'function', 'ZipBuilder.inspect must exist for real ZIP inspection');

  const bytes = DocxBuilder.buildDocx({
    title: 'Test',
    platform: 'chatgpt',
    messages: [{
      role: 'assistant',
      text: 'Hello',
      attachments: [{ id: 'att_bad', kind: 'image', filename: 'bad.png', mimeType: 'image/png', dataURI: 'data:image/png;base64,!!!invalid!!!' }]
    }]
  });
  assert.ok(bytes instanceof Uint8Array && bytes.length > 0);
  const entries = zipBuilder.inspect(bytes);
  assert.ok(entries.length > 0, 'DOCX ZIP must contain real OpenXML entries');
  assert.ok(entries.some((e) => e.name === 'word/document.xml'), 'DOCX ZIP must contain word/document.xml');
  assert.equal(entries.some((e) => e.name.startsWith('word/media/')), false, 'Malformed base64 must not emit 0-byte word/media/ entry');
});

test('pdf_builder safely handles malformed base64 in browser mode without throwing', () => {
  const pdfPath = path.join(ROOT, 'extension/src/core/portability/pdf_builder.js');
  const code = fs.readFileSync(pdfPath, 'utf8');
  const chatgptWidgets = require(path.join(ROOT, 'extension/src/core/chatgpt_widgets.js'));

  const sandbox = {
    Lossy: { ChatGPTWidgets: chatgptWidgets },
    atob: (str) => {
      if (/[^A-Za-z0-9+/=]/.test(str)) throw new Error('InvalidCharacterError');
      return Buffer.from(str, 'base64').toString('binary');
    },
    Uint8Array,
    TextEncoder,
    TextDecoder
  };
  sandbox.globalThis = sandbox;

  vm.runInNewContext(code, sandbox);
  const pdf = sandbox.Lossy.PdfBuilder.buildPdf({
    title: 'Test PDF',
    platform: 'gemini',
    messages: [{
      role: 'assistant',
      text: 'Hello PDF',
      attachments: [{ id: 'att_bad', kind: 'image', filename: 'bad.png', mimeType: 'image/png', dataURI: 'data:image/png;base64,!!!bad!!!' }]
    }]
  });
  assert.ok(pdf instanceof Uint8Array && pdf.length > 0);
  assert.equal(new TextDecoder('ascii').decode(pdf.subarray(0, 5)), '%PDF-');
});

test('html_builder styles code copy button, inline code, missing image notice, ol and hr', () => {
  const htmlBuilder = require(path.join(ROOT, 'extension/src/core/portability/html_builder.js'));
  const out = htmlBuilder.buildStandaloneHtml({
    title: 'HTML Polish',
    sourcePlatform: 'gemini',
    messages: [{ role: 'assistant', text: 'Use `foo()`\n\n```js\nconsole.log(1);\n```\n\n1. First\n\n---' }]
  });
  assert.ok(out.includes('.l-code-head{display:flex;justify-content:space-between;align-items:center;'));
  assert.ok(out.includes('.l-copy-btn{'));
  assert.ok(out.includes('.l-missing-img{'));
  assert.ok(out.includes('.l-turn-body :not(pre)>code{'));
  assert.ok(out.includes('.l-turn-body ul,.l-turn-body ol{'));
  assert.ok(out.includes('.l-turn-body hr{'));
});

test('multi_platform_adapter keeps rendered content image with alt="Gemini" when naturalWidth is 0', () => {
  const mp = require(path.join(ROOT, 'extension/src/platforms/multi_platform_adapter.js'));
  const fakeImg = {
    tagName: 'IMG',
    currentSrc: 'https://lh3.googleusercontent.com/gg/chart-1234',
    naturalWidth: 0,
    width: 0,
    height: 0,
    getBoundingClientRect: () => ({ width: 640, height: 360 }),
    getAttribute: (name) => (name === 'alt' ? 'Gemini' : name === 'src' ? 'https://lh3.googleusercontent.com/gg/chart-1234' : null),
    closest: () => null
  };
  const fakeTurn = {
    tagName: 'MODEL-RESPONSE',
    className: '',
    childNodes: [],
    querySelector: () => null,
    querySelectorAll: (sel) => (sel === 'img' ? [fakeImg] : [])
  };
  const fakeDoc = {
    title: 'Chart Test - Gemini',
    querySelector: () => null,
    querySelectorAll: (sel) => (sel.includes('model-response') ? [fakeTurn] : [])
  };
  const conv = mp.extractGeminiDom(fakeDoc, 'https://gemini.google.com/app/test123');
  assert.equal(conv.messages.length, 1);
  assert.equal(conv.messages[0].attachments.length, 1);
});

test('multi_platform_content fetchAsDataUri rejects spoofed image/png HTML blobs', async () => {
  const mpContentCode = fs.readFileSync(path.join(ROOT, 'extension/src/content/multi_platform_content.js'), 'utf8');
  let onMsg = null;
  const fakeImg = {
    tagName: 'IMG',
    currentSrc: 'https://lh3.googleusercontent.com/gg/spoof.png',
    naturalWidth: 0,
    width: 320,
    height: 240,
    getBoundingClientRect: () => ({ width: 320, height: 240 }),
    getAttribute: (k) => (k === 'src' ? 'https://lh3.googleusercontent.com/gg/spoof.png' : null),
    closest: () => null
  };
  const fakeDoc = {
    title: 'Spoof - Gemini',
    body: { nodeType: 1 },
    documentElement: { nodeType: 1 },
    querySelector: () => null,
    querySelectorAll: (sel) => {
      if (sel.includes('model-response')) return [{
        tagName: 'MODEL-RESPONSE',
        className: '',
        childNodes: [{ nodeType: 3, textContent: 'Image below' }],
        querySelector: () => null,
        querySelectorAll: (s) => (s === 'img' ? [fakeImg] : [])
      }];
      return [];
    }
  };
  const sandbox = {
    window: {
      location: { href: 'https://gemini.google.com/app/spoof1' },
      addEventListener: () => {}
    },
    document: fakeDoc,
    chrome: {
      runtime: {
        id: 'ext-1',
        onMessage: { addListener: (fn) => { onMsg = fn; } },
        sendMessage: (_msg, cb) => cb({ success: false, error: 'blocked' })
      }
    },
    fetch: async () => ({
      ok: true,
      headers: { get: () => 'image/png' },
      blob: async () => ({
        size: 32,
        type: 'image/png',
        arrayBuffer: async () => makeArrayBuffer(Buffer.from('<html>not a png</html>'))
      })
    }),
    URL,
    AbortController,
    Uint8Array,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    setTimeout,
    clearTimeout,
    console
  };
  sandbox.globalThis = sandbox;
  sandbox.Lossy = { MultiPlatform: require(path.join(ROOT, 'extension/src/platforms/multi_platform_adapter.js')) };
  vm.runInNewContext(mpContentCode, sandbox);

  const res = await new Promise((resolve) => {
    onMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'spoof1' }, { id: 'ext-1' }, resolve);
  });
  assert.equal(res.success, true);
  assert.equal(res.data.messages[0].attachments[0].dataURI, null, 'Spoofed HTML blob with image/png MIME must NOT be embedded');
});

test('popup.css enforces explicit body.theme-dark and full body.theme-light parity', () => {
  const popupCss = fs.readFileSync(path.join(ROOT, 'extension/src/popup/popup.css'), 'utf8');
  assert.ok(popupCss.includes('body.theme-dark'), 'popup.css must define explicit body.theme-dark overrides');
  assert.ok(popupCss.includes('body:not(.theme-dark)'), 'prefers-color-scheme: light rules must defer to explicit body.theme-dark');
  assert.ok(popupCss.includes('body.theme-light :is(.transit-card, .status-card'), 'body.theme-light must cover Crystal Obsidian cards');
  assert.ok(popupCss.includes('body.theme-light #btn-capture-update'), 'body.theme-light must style the primary capture button');
});

test('cross-surface theme preference uses lossy_theme_preference + chrome.storage.onChanged in popup, document, and workspace', () => {
  for (const rel of ['extension/src/popup/popup.js', 'extension/src/documents/document.js', 'extension/src/workspace/workspace.js']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(src.includes('lossy_theme_preference'), `${rel} must use lossy_theme_preference`);
    assert.ok(src.includes('chrome.storage.onChanged'), `${rel} must listen to chrome.storage.onChanged`);
  }
});

test('docx_builder refuses to mislabel AVIF bytes as .png and preserves dynamic origin label', async () => {
  const docxBuilder = require(path.join(ROOT, 'extension/src/core/portability/docx_builder.js'));
  const zipBuilder = require(path.join(ROOT, 'extension/src/core/portability/zip_builder.js'));
  const avifBytes = Buffer.from([
    0, 0, 0, 0x10,
    0x66, 0x74, 0x79, 0x70,
    0x61, 0x76, 0x69, 0x66,
    0, 0, 0, 0
  ]);
  const bytes = docxBuilder.buildDocx({
    title: 'AVIF Test',
    source: { platform: 'gemini' },
    messages: [{
      role: 'assistant',
      text: 'See image',
      attachments: [{
        id: 'att_avif',
        kind: 'image',
        filename: 'photo.avif',
        mimeType: 'image/avif',
        data: new Uint8Array(avifBytes)
      }]
    }]
  });
  const entries = zipBuilder.inspect(bytes);
  assert.equal(entries.some((e) => e.name.startsWith('word/media/')), false, 'AVIF must not be written as fake .png inside DOCX');
  const parsed = zipBuilder.parseZip(bytes);
  const docXml = new TextDecoder().decode(parsed['word/document.xml']);
  assert.ok(docXml.includes('AVIF'), 'DOCX must include explicit AVIF incompatibility notice');
  assert.ok(docXml.includes('GEMINI'), 'DOCX fallback origin must reflect Gemini instead of hardcoded ChatGPT');
});

test('multi_platform_adapter reports partial integrity for DOM-only captures and preserves widget fallback when canvas fails', () => {
  const mp = require(path.join(ROOT, 'extension/src/platforms/multi_platform_adapter.js'));
  const failingCanvas = {
    tagName: 'CANVAS',
    width: 400,
    height: 300,
    getBoundingClientRect: () => ({ width: 400, height: 300 }),
    getAttribute: () => null,
    closest: () => null,
    toDataURL: () => { throw new Error('SecurityError: tainted canvas'); }
  };
  const chartCard = {
    tagName: 'DIV',
    className: 'rrc-card',
    getBoundingClientRect: () => ({ width: 500, height: 300 }),
    getAttribute: () => null,
    closest: () => null,
    contains: (el) => el === failingCanvas,
    querySelector: (s) => (s === '.rrc-title' ? { textContent: 'Fallback Chart' } : null)
  };
  const fakeTurn = {
    tagName: 'MODEL-RESPONSE',
    className: '',
    childNodes: [{ nodeType: 3, textContent: 'Chart response' }],
    querySelector: () => null,
    querySelectorAll: (sel) => {
      if (sel === 'canvas') return [failingCanvas];
      if (sel.includes('.rrc-card')) return [chartCard];
      return [];
    }
  };
  const fakeDoc = {
    title: 'Canvas Test - Gemini',
    querySelector: () => null,
    querySelectorAll: (sel) => (sel.includes('model-response') ? [fakeTurn] : [])
  };
  const conv = mp.extractGeminiDom(fakeDoc, 'https://gemini.google.com/app/canvas1');
  assert.equal(conv.integrity.status, 'partial', 'DOM-only Gemini capture must honestly report partial integrity');
  assert.equal(conv.integrity.reason, 'DOM_ONLY_UNVERIFIED_HISTORY');
  assert.equal(conv.messages[0].attachments.length, 1, 'Failed canvas extraction must NOT suppress visual widget fallback');
  assert.equal(conv.messages[0].attachments[0].sourceType, 'gemini-visual-widget');
});

test('popup recoverStoredImages guards against resurrecting deleted conversations', () => {
  const popupSrc = fs.readFileSync(path.join(ROOT, 'extension/src/popup/popup.js'), 'utf8');
  assert.ok(popupSrc.includes('expectedWipeEpoch:wipeEpoch'), 'recoverStoredImages must pass expectedWipeEpoch');
  assert.ok(popupSrc.includes('expectedIdbWipeEpoch:idbWipeEpoch'), 'recoverStoredImages must pass expectedIdbWipeEpoch');
  assert.ok(popupSrc.includes('if(!stillPresent)'), 'recoverStoredImages must refuse to re-insert a deleted conversation');
});

test('content_script preserves ChatGPT button-wrapped content images and extracts live canvas in h4/article fallbacks', () => {
  const csSrc = fs.readFileSync(path.join(ROOT, 'extension/src/content/content_script.js'), 'utf8');
  assert.ok(csSrc.includes("if (img.closest?.('button, [role=\"button\"]') && !(w >= 80 && h >= 48)) return false;"), 'isContentImage must keep large content images wrapped in buttons');
  const canvasCalls = (csSrc.match(/extractLiveCanvasAttachments\(/g) || []).length;
  assert.equal(canvasCalls, 3, `Expected 3 call sites (turn, h4, article) for extractLiveCanvasAttachments, found ${canvasCalls}`);
});

test('inpage_selector preserves selection when an assistant fenced code block grows during streaming', () => {
  const sel = require(path.join(ROOT, 'extension/src/content/inpage_selector.js'));
  let htmlText = '```js\nconst a = 1;\n```';
  const body = { contains: () => true, appendChild() {} };
  const el = {
    nodeType: 1,
    tagName: 'MODEL-RESPONSE',
    className: '',
    isConnected: true,
    getAttribute: (k) => (k === 'data-message-id' ? 'msg-stream-1' : null),
    classList: { add() {}, remove() {}, toggle() {} },
    appendChild() {},
    cloneNode: () => ({ innerText: htmlText, textContent: htmlText, querySelectorAll: () => [] })
  };
  const doc = {
    title: 'Streaming Code',
    head: { appendChild() {} },
    body,
    getElementById: () => null,
    createElement: () => ({
      id: '',
      className: '',
      textContent: '',
      style: { cssText: '' },
      setAttribute() {},
      addEventListener() {},
      appendChild() {},
      remove() {},
      querySelector: () => null,
      attachShadow: () => ({ appendChild() {}, getElementById: () => null })
    }),
    addEventListener() {},
    removeEventListener() {},
    querySelectorAll: (s) => (s === 'user-query, model-response' ? [el] : [])
  };
  const win = { location: { href: 'https://gemini.google.com/app/s1', pathname: '/app/s1' }, setInterval: () => 1, clearInterval() {} };
  const ctrl = sel.createController(doc, win);
  assert.equal(ctrl.start().active, true);
  ctrl.selectAll();
  htmlText = '```js\nconst a = 1;\nconst b = 2;\n```';
  const turns = ctrl.collectSelectedTurns();
  assert.equal(turns.length, 1, 'Streaming fenced code block must remain selected when closing fence shifts downward');
  assert.ok(turns[0].text.includes('const b = 2;'));
  ctrl.stop();
});

test('multi_platform_content rejects mixed DOM with matching data-conversation-id and allows short repeated assistant replies', async () => {
  const listeners = [];
  let currentHref = 'https://gemini.google.com/app/convA';
  let mainDeclaredId = 'c_convA';
  let turns = [
    { role: 'user', text: 'Pregunta original de A' },
    { role: 'assistant', text: 'Respuesta detallada exclusiva de la conversación A con suficiente longitud para identificarla claramente.' }
  ];
  const adapter = {
    detectPlatform: (u) => {
      const m = String(u || '').match(/\/app\/([^/?#]+)/i);
      return m ? { platform: 'gemini', conversationId: m[1] } : null;
    },
    extractClaudeDom(_doc, u) { return this.extractGeminiDom(_doc, u); },
    extractGeminiDom(_doc, u) {
      const m = String(u || '').match(/\/app\/([^/?#]+)/i);
      const cid = m ? m[1] : 'tmp';
      return {
        canonicalId: `conv_gemini_${cid}`,
        title: 'Test',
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
    window: { location: { get href() { return currentHref; }, origin: 'https://gemini.google.com' }, addEventListener() {} },
    history: historyObj,
    document: {
      querySelector(sel) {
        if (sel.includes('main [data-conversation-id]') && mainDeclaredId) {
          return { getAttribute: (k) => (k === 'data-conversation-id' ? mainDeclaredId : null), closest: () => null };
        }
        return null;
      },
      body: {}
    },
    chrome: { runtime: { id: 'test-ext', onMessage: { addListener(fn) { listeners.push(fn); } } } },
    globalThis: null,
    Lossy: { MultiPlatform: adapter },
    AbortController,
    setTimeout,
    clearTimeout,
    URL
  };
  sandbox.globalThis = sandbox;
  const code = fs.readFileSync(path.join(ROOT, 'extension/src/content/multi_platform_content.js'), 'utf8');
  vm.runInNewContext(code, sandbox);
  const callMsg = (msg) => new Promise((resolve) => { listeners[0](msg, { id: 'test-ext' }, resolve); });

  // 1. Capture conversation A
  assert.equal((await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'convA' })).success, true);

  // 2. Mixed DOM: SPA updated main [data-conversation-id] to c_convB AND user prompt,
  //    but left A's substantive assistant reply mounted -> MUST reject as STALE_DOM
  historyObj.pushState({}, '', 'https://gemini.google.com/app/convB');
  mainDeclaredId = 'c_convB';
  turns = [
    { role: 'user', text: 'Pregunta completamente nueva de B' },
    { role: 'assistant', text: 'Respuesta detallada exclusiva de la conversación A con suficiente longitud para identificarla claramente.' }
  ];
  const resMixed = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'convB' });
  assert.equal(resMixed.success, false, 'Mixed DOM with substantive stale assistant reply must be rejected even when data-conversation-id matches');
  assert.match(resMixed.error, /STALE_DOM/);

  // 3. Exact foreign signature even when data-conversation-id matches -> MUST reject
  turns = [
    { role: 'user', text: 'Pregunta original de A' },
    { role: 'assistant', text: 'Respuesta detallada exclusiva de la conversación A con suficiente longitud para identificarla claramente.' }
  ];
  const resExactForeign = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'convB' });
  assert.equal(resExactForeign.success, false, 'Exact foreign signature must be rejected even when data-conversation-id matches');

  // 4. Legitimate repeated short assistant reply in a distinct conversation with fresh user turn -> MUST succeed
  historyObj.pushState({}, '', 'https://gemini.google.com/app/convC');
  mainDeclaredId = 'c_convC';
  turns = [
    { role: 'user', text: 'Gracias por ayudarme' },
    { role: 'assistant', text: '¡De nada!' }
  ];
  assert.equal((await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'convC' })).success, true);

  historyObj.pushState({}, '', 'https://gemini.google.com/app/convD');
  mainDeclaredId = 'c_convD';
  turns = [
    { role: 'user', text: 'Excelente explicación sobre índices SQL' },
    { role: 'assistant', text: '¡De nada!' }
  ];
  const resRepeatedShort = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'convD' });
  assert.equal(resRepeatedShort.success, true, 'Short repeated generic assistant reply with distinct fresh user turn must be allowed');

  // 5. Short factual foreign assistant reply (e.g. a date, <60 chars) in mixed DOM -> MUST reject
  historyObj.pushState({}, '', 'https://gemini.google.com/app/convE');
  mainDeclaredId = 'c_convE';
  turns = [
    { role: 'user', text: '¿Cuándo entregamos?' },
    { role: 'assistant', text: 'La fecha acordada es el 12 de enero' }
  ];
  assert.equal((await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'convE' })).success, true);

  historyObj.pushState({}, '', 'https://gemini.google.com/app/convF');
  mainDeclaredId = 'c_convF';
  turns = [
    { role: 'user', text: 'Pregunta completamente distinta de F' },
    { role: 'assistant', text: 'La fecha acordada es el 12 de enero' }
  ];
  const resShortFactual = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'convF' });
  assert.equal(resShortFactual.success, false, 'Short factual foreign assistant reply must be rejected in mixed DOM even when data-conversation-id matches');
  assert.match(resShortFactual.error, /STALE_DOM/);

  // 6. Substantive "Yes" / "No" from previous chat in mixed DOM -> MUST also reject
  historyObj.pushState({}, '', 'https://gemini.google.com/app/convG');
  mainDeclaredId = 'c_convG';
  turns = [
    { role: 'user', text: '¿Confirmas el borrado?' },
    { role: 'assistant', text: 'Yes' }
  ];
  assert.equal((await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'convG' })).success, true);
  historyObj.pushState({}, '', 'https://gemini.google.com/app/convH');
  mainDeclaredId = 'c_convH';
  turns = [
    { role: 'user', text: 'Pregunta distinta de H' },
    { role: 'assistant', text: 'Yes' }
  ];
  const resYesStale = await callMsg({ action: 'ACQUIRE_CONVERSATION', conversationId: 'convH' });
  assert.equal(resYesStale.success, false, 'Yes/No foreign assistant replies must be rejected in mixed DOM');
  assert.match(resYesStale.error, /STALE_DOM/);
});

test('multi_platform_content fails closed when capturedUrl is missing from CAPTURE_VISIBLE_TAB response', () => {
  const mpcSrc = fs.readFileSync(path.join(ROOT, 'extension/src/content/multi_platform_content.js'), 'utf8');
  assert.ok(mpcSrc.includes('if (!capRes.capturedUrl || capRes.capturedUrl !== startHref)'), 'captureElementRegionDataUri must fail closed when capturedUrl is absent');
});

test('project_bundle accepts valid uppercase SHA-256 hex digests in receipt.json', async () => {
  const zipBuilder = require(path.join(ROOT, 'extension/src/core/portability/zip_builder.js'));
  const cryptoUtil = require(path.join(ROOT, 'extension/src/core/crypto_util.js'));
  const projectBundle = require(path.join(ROOT, 'extension/src/core/portability/project_bundle.js'));
  const convObj = {
    canonicalId: 'conv_gemini_upper1',
    title: 'Uppercase SHA Test',
    source: { platform: 'gemini' },
    messages: [{ id: 'm1', role: 'user', text: 'Hola' }]
  };
  const projObj = {
    version: '1.1',
    name: 'Test Project',
    sourceIds: ['conv_gemini_upper1'],
    sources: [{ canonicalId: 'conv_gemini_upper1', path: 'conversations/c1.json' }]
  };
  const enc = new TextEncoder();
  const cBytes = enc.encode(JSON.stringify(convObj));
  const pBytes = enc.encode(JSON.stringify(projObj));
  const receiptBytes = enc.encode(JSON.stringify({
    fileHashes: {
      'conversations/c1.json': cryptoUtil.sha256(cBytes).toUpperCase(),
      'project.json': cryptoUtil.sha256(pBytes).toUpperCase()
    }
  }));
  const archive = zipBuilder.createZip({
    'conversations/c1.json': cBytes,
    'project.json': pBytes,
    'portability/receipt.json': receiptBytes
  });
  const parsed = await projectBundle.readProjectPackage(archive);
  assert.equal(parsed.project.name, 'Test Project');
  assert.equal(parsed.sources.length, 1);
});

test('document.js prioritizes lossy_theme_preference, listens to OS theme changes, and chunks base64', () => {
  const docSrc = fs.readFileSync(path.join(ROOT, 'extension/src/documents/document.js'), 'utf8');
  assert.ok(docSrc.includes("localStorage.getItem('lossy_theme_preference')||localStorage.getItem('lossy_studio_theme')"), 'document.js must prioritize lossy_theme_preference on initial paint');
  assert.ok(docSrc.includes("themeMedia.addEventListener('change'"), 'document.js must track live OS theme changes in system mode');
  assert.ok(docSrc.includes('bytes.subarray(i,i+0x8000)'), 'document.js must chunk Uint8Array base64 conversion');
});

test('html_builder surfaces partial integrity notice in archive metadata', () => {
  const htmlBuilder = require(path.join(ROOT, 'extension/src/core/portability/html_builder.js'));
  const html = htmlBuilder.buildStandaloneHtml({
    title: 'Partial Gemini',
    source: { platform: 'gemini' },
    integrity: { status: 'partial', reason: 'DOM_ONLY_UNVERIFIED_HISTORY' },
    messages: [{ id: 'm1', role: 'user', text: 'Hola' }]
  });
  assert.ok(html.includes('Captura parcial (solo mensajes disponibles)'), 'Offline HTML archive must declare partial captures honestly');
});

test('liner_db updates legacy DOM-only captured record with newer partial DOM-only capture while protecting structured captures', async () => {
  const { LinerDB } = require(path.join(ROOT, 'extension/src/core/storage/liner_db.js'));
  const db = new LinerDB();
  await db.saveConversation({
    canonicalId: 'conv_gemini_dom1',
    title: 'Gemini Old',
    source: { platform: 'gemini', conversationId: 'dom1', acquisitionMethod: 'dom-passive' },
    integrity: { status: 'captured', acquisitionMethod: 'dom-passive' },
    messages: [{ id: 'm1', role: 'user', text: 'Hola' }, { id: 'm2', role: 'assistant', text: 'Vieja' }]
  });
  await db.saveConversation({
    canonicalId: 'conv_gemini_dom1',
    title: 'Gemini New',
    source: { platform: 'gemini', conversationId: 'dom1', acquisitionMethod: 'dom-passive' },
    integrity: { status: 'partial', acquisitionMethod: 'dom-passive' },
    messages: [
      { id: 'm1', role: 'user', text: 'Hola' },
      { id: 'm2', role: 'assistant', text: 'Nueva' },
      { id: 'm3', role: 'user', text: 'Seguimiento' }
    ]
  });
  const updated = await db.getConversation('conv_gemini_dom1');
  assert.equal(updated.messages.length, 3, 'Newer DOM-only partial capture must update legacy DOM-only captured record');
  assert.equal(updated.integrity.status, 'partial');

  // Structured verified capture MUST still be protected from partial overwrite
  await db.saveConversation({
    canonicalId: 'conv_chatgpt_str1',
    title: 'ChatGPT Structured',
    source: { platform: 'chatgpt', conversationId: 'str1', acquisitionMethod: 'structured-session' },
    integrity: { status: 'captured', acquisitionMethod: 'structured-session', browserVerified: true },
    messages: [{ id: 'm1', role: 'user', text: 'Uno' }, { id: 'm2', role: 'assistant', text: 'Dos' }]
  });
  await db.saveConversation({
    canonicalId: 'conv_chatgpt_str1',
    title: 'ChatGPT Partial',
    source: { platform: 'chatgpt', conversationId: 'str1', acquisitionMethod: 'dom-passive' },
    integrity: { status: 'partial', acquisitionMethod: 'dom-passive' },
    messages: [{ id: 'm1', role: 'user', text: 'Uno' }, { id: 'm2', role: 'assistant', text: 'Dos' }, { id: 'm3', role: 'user', text: 'Tres' }]
  });
  const kept = await db.getConversation('conv_chatgpt_str1');
  assert.equal(kept.messages.length, 2, 'Verified structured-session capture must remain protected from partial overwrite');
  assert.equal(kept.integrity.status, 'captured');
});

test('document_model warns on partial integrity and popup/content_script fix AVIF ext, PDF delete guard, and status tokens', async () => {
  const docModel = require(path.join(ROOT, 'extension/src/core/portability/document_model.js'));
  const prepared = await docModel.prepare([{
    canonicalId: 'conv_gemini_p1',
    title: 'Partial Doc',
    source: { platform: 'gemini', conversationId: 'p1' },
    integrity: { status: 'partial', reason: 'DOM_ONLY_UNVERIFIED_HISTORY' },
    messages: [{ id: 'm1', role: 'user', text: 'Hola' }]
  }]);
  assert.ok(prepared.warnings.some((w) => /capturas parciales/i.test(w)), 'Document Studio must warn when source capture is partial');
  assert.ok(prepared.html.includes('integrity-notice'), 'Printed PDF HTML must include visible partial integrity notice');
  assert.ok(prepared.markdown.includes('> **Integridad**: Captura parcial'), 'Studio Markdown must include partial integrity notice');

  const docSrc = fs.readFileSync(path.join(ROOT, 'extension/src/documents/document.js'), 'utf8');
  assert.ok(docSrc.includes("/\\.avif$/i.test(name)?'image/avif'"), 'Studio single-file Markdown must label .avif as image/avif');

  const mpcSrc = fs.readFileSync(path.join(ROOT, 'extension/src/content/multi_platform_content.js'), 'utf8');
  assert.ok(mpcSrc.includes("att.mimeType.includes('avif') ? 'avif'"), 'Hydrated AVIF must rename .png filename to .avif');

  const popupSrc = fs.readFileSync(path.join(ROOT, 'extension/src/popup/popup.js'), 'utf8');
  assert.ok(popupSrc.includes('deletedCanonicalIds.has(extractedData.canonicalId)'), 'Repeated PDF clicks must remember deleted conversations');
  assert.ok(popupSrc.includes('updateOnlyIfExists:true'), 'recoverStoredImages must atomically refuse saving a deleted record');
  assert.ok(popupSrc.includes('expectedWipeEpoch: pdfWipeEpoch'), 'PDF flow must pass expectedWipeEpoch when saving');

  const popupCss = fs.readFileSync(path.join(ROOT, 'extension/src/popup/popup.css'), 'utf8');
  const darkBlock = popupCss.match(/body\.theme-dark\s*\{[\s\S]*?\n\}/)?.[0] || '';
  const lightBlock = popupCss.match(/body\.theme-light\s*\{[\s\S]*?\n\}/)?.[0] || '';
  for (const tok of ['--status-ready', '--status-amber', '--status-red', '--status-idle']) {
    assert.ok(darkBlock.includes(tok), `body.theme-dark must define ${tok}`);
    assert.ok(lightBlock.includes(tok), `body.theme-light must define ${tok}`);
  }
});

test('liner_db preserves partial history when new partial capture has no overlap and rejects updateOnlyIfExists after delete', async () => {
  const { LinerDB } = require(path.join(ROOT, 'extension/src/core/storage/liner_db.js'));
  const db = new LinerDB();
  await db.saveConversation({
    canonicalId: 'conv_gemini_disjoint',
    title: 'Disjoint Test',
    source: { platform: 'gemini', conversationId: 'disjoint', acquisitionMethod: 'dom-passive' },
    integrity: { status: 'partial', acquisitionMethod: 'dom-passive' },
    messages: [{ id: 'a1', role: 'user', text: 'Primero' }, { id: 'a2', role: 'assistant', text: 'Respuesta uno' }]
  });
  await db.saveConversation({
    canonicalId: 'conv_gemini_disjoint',
    title: 'Disjoint Test',
    source: { platform: 'gemini', conversationId: 'disjoint', acquisitionMethod: 'dom-passive' },
    integrity: { status: 'partial', acquisitionMethod: 'dom-passive' },
    messages: [
      { id: 'b1', role: 'user', text: 'Segundo' },
      { id: 'b2', role: 'assistant', text: 'Respuesta dos' },
      { id: 'b3', role: 'user', text: 'Tercero' }
    ]
  });
  const merged = await db.getConversation('conv_gemini_disjoint');
  assert.ok(merged.messages.some((m) => m.id === 'a1'), 'Disjoint partial capture must not wipe prior partial turns');
  assert.ok(merged.messages.some((m) => m.id === 'b3'), 'Disjoint partial capture must retain newly observed turns');

  await db.deleteConversation('conv_gemini_disjoint');
  await assert.rejects(
    () => db.saveConversation({
      canonicalId: 'conv_gemini_disjoint',
      title: 'Ghost',
      source: { platform: 'gemini', conversationId: 'disjoint', acquisitionMethod: 'dom-passive' },
      integrity: { status: 'partial' },
      messages: [{ id: 'g1', role: 'user', text: 'Resurrección' }]
    }, { updateOnlyIfExists: true }),
    /RECORD_DELETED/
  );
  assert.equal(await db.getConversation('conv_gemini_disjoint'), null, 'Deleted conversation must remain deleted');

  // Shorter partial capture with newly recovered binary for a shared asset MUST hydrate existing complete record
  const recoveredUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  await db.saveConversation({
    canonicalId: 'conv_chatgpt_hydr1',
    title: 'Hydrate Guard',
    source: { platform: 'chatgpt', conversationId: 'hydr1', acquisitionMethod: 'structured-session' },
    integrity: { status: 'captured', acquisitionMethod: 'structured-session', browserVerified: true },
    attachments: [{ id: 'att_1', fileId: 'file_abc123', filename: 'chart.png', mimeType: 'image/png', availability: 'referenced' }],
    messages: [
      { id: 'm1', role: 'user', text: 'Uno' },
      { id: 'm2', role: 'assistant', text: 'Dos', attachments: [{ id: 'att_1', fileId: 'file_abc123', filename: 'chart.png', mimeType: 'image/png', availability: 'referenced' }] },
      { id: 'm3', role: 'user', text: 'Tres' }
    ]
  });
  await db.saveConversation({
    canonicalId: 'conv_chatgpt_hydr1',
    title: 'Hydrate Guard',
    source: { platform: 'chatgpt', conversationId: 'hydr1', acquisitionMethod: 'dom-passive' },
    integrity: { status: 'partial', acquisitionMethod: 'dom-passive' },
    attachments: [{ id: 'att_1', fileId: 'file_abc123', filename: 'chart.png', mimeType: 'image/png', dataURI: recoveredUri, availability: 'embedded' }],
    messages: [
      { id: 'm2', role: 'assistant', text: 'Dos', attachments: [{ id: 'att_1', fileId: 'file_abc123', filename: 'chart.png', mimeType: 'image/png', dataURI: recoveredUri, availability: 'embedded' }] }
    ]
  });
  const hydratedRec = await db.getConversation('conv_chatgpt_hydr1');
  assert.equal(hydratedRec.messages.length, 3, 'Existing verified messages must be preserved');
  assert.equal(hydratedRec.attachments[0].dataURI, recoveredUri, 'Newly recovered binary must hydrate into existing verified record');
  assert.equal(hydratedRec.messages[1].attachments[0].dataURI, recoveredUri, 'Message-level attachment must receive recovered binary');

  // Top-level-only recovered binary in incoming.attachments must also propagate to matching message-level copy
  await db.saveConversation({
    canonicalId: 'conv_chatgpt_hydr2',
    title: 'Top-Level Only Hydrate',
    source: { platform: 'chatgpt', conversationId: 'hydr2', acquisitionMethod: 'structured-session' },
    integrity: { status: 'captured', acquisitionMethod: 'structured-session', browserVerified: true },
    attachments: [{ id: 'att_2', fileId: 'file_xyz789', filename: 'plot.png', mimeType: 'image/png', availability: 'referenced' }],
    messages: [
      { id: 'm1', role: 'user', text: 'Uno' },
      { id: 'm2', role: 'assistant', text: 'Dos', attachments: [{ id: 'att_2', fileId: 'file_xyz789', filename: 'plot.png', mimeType: 'image/png', availability: 'referenced' }] },
      { id: 'm3', role: 'user', text: 'Tres' }
    ]
  });
  await db.saveConversation({
    canonicalId: 'conv_chatgpt_hydr2',
    title: 'Top-Level Only Hydrate',
    source: { platform: 'chatgpt', conversationId: 'hydr2', acquisitionMethod: 'dom-passive' },
    integrity: { status: 'partial', acquisitionMethod: 'dom-passive' },
    attachments: [{ id: 'att_2', fileId: 'file_xyz789', filename: 'plot.png', mimeType: 'image/png', dataURI: recoveredUri, availability: 'embedded' }],
    messages: [{ id: 'm1', role: 'user', text: 'Uno' }]
  });
  const topHydrated = await db.getConversation('conv_chatgpt_hydr2');
  assert.equal(topHydrated.messages[1].attachments[0].dataURI, recoveredUri, 'Top-level recovered binary must propagate to matching message attachment');

  // Message omitted from recapture with image ONLY in content.attachments must NOT gain an empty attachments: []
  await db.saveConversation({
    canonicalId: 'conv_chatgpt_hydr3',
    title: 'Preserve content.attachments',
    source: { platform: 'chatgpt', conversationId: 'hydr3', acquisitionMethod: 'structured-session' },
    integrity: { status: 'captured', acquisitionMethod: 'structured-session', browserVerified: true },
    attachments: [{ id: 'att_3', fileId: 'file_keep999', filename: 'keep.png', mimeType: 'image/png', dataURI: recoveredUri, availability: 'embedded' }],
    messages: [
      { id: 'm1', role: 'user', text: 'Uno' },
      { id: 'm2', role: 'assistant', text: 'Dos', content: { text: 'Dos', attachments: [{ id: 'att_3', fileId: 'file_keep999', filename: 'keep.png', mimeType: 'image/png', dataURI: recoveredUri, availability: 'embedded' }] } },
      { id: 'm3', role: 'user', text: 'Tres' }
    ]
  });
  await db.saveConversation({
    canonicalId: 'conv_chatgpt_hydr3',
    title: 'Preserve content.attachments',
    source: { platform: 'chatgpt', conversationId: 'hydr3', acquisitionMethod: 'dom-passive' },
    integrity: { status: 'partial', acquisitionMethod: 'dom-passive' },
    attachments: [{ id: 'att_4', fileId: 'file_other1', filename: 'other.png', mimeType: 'image/png', dataURI: recoveredUri, availability: 'embedded' }],
    messages: [{ id: 'm1', role: 'user', text: 'Uno' }]
  });
  const preservedContentOnly = await db.getConversation('conv_chatgpt_hydr3');
  assert.equal(Object.prototype.hasOwnProperty.call(preservedContentOnly.messages[1], 'attachments'), false, 'Must not inject empty attachments: [] when message only had content.attachments');
  assert.equal(preservedContentOnly.messages[1].content.attachments[0].dataURI, recoveredUri, 'Existing content.attachments must stay intact');

  // Verify popup initial save clearAll handling marks deletedCanonicalIds
  const popupSrc = fs.readFileSync(path.join(ROOT, 'extension/src/popup/popup.js'), 'utf8');
  assert.ok(popupSrc.includes("if (error?.code === 'WRITE_ABORTED_BY_CLEAR_ALL'"), 'Initial save clearAll abort must mark canonicalId in deletedCanonicalIds');
});

test('light mode preserves obsidian contrast behind the crystalline white Lossy logo', () => {
  const popupCss = fs.readFileSync(path.join(ROOT, 'extension/src/popup/popup.css'), 'utf8');
  const wsCss = fs.readFileSync(path.join(ROOT, 'extension/src/workspace/workspace.css'), 'utf8');
  assert.ok(popupCss.includes('body.theme-light .brand-glyph-box { background: linear-gradient(160deg, #2b2d33 0%, #0e0f12 100%)'), 'popup body.theme-light must keep obsidian badge behind white logo');
  assert.ok(popupCss.includes('body:not(.theme-dark) .brand-glyph-box { background: linear-gradient(160deg, #2b2d33 0%, #0e0f12 100%)'), 'popup prefers-color-scheme light must keep obsidian badge behind white logo');
  assert.ok(wsCss.includes('body.theme-light .brand-glyph-box { background: linear-gradient(160deg, #2b2d33 0%, #0e0f12 100%)'), 'workspace body.theme-light must keep obsidian badge behind white logo');
});
