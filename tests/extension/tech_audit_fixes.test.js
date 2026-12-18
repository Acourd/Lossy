'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');

test('service_worker FETCH_IMAGE_DATA_URI validates image magic bytes', async () => {
  const swPath = path.join(ROOT, 'extension/src/background/service_worker.js');
  const code = fs.readFileSync(swPath, 'utf8');
  let onMessageHandler = null;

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
      if (url.includes('fake-html')) {
        const htmlBytes = Buffer.from('<html><body>Not an image</body></html>');
        return {
          ok: true,
          headers: { get: () => 'image/png' },
          arrayBuffer: async () => htmlBytes.buffer.slice(htmlBytes.byteOffset, htmlBytes.byteOffset + htmlBytes.byteLength)
        };
      }
      if (url.includes('avif-mif1')) {
        const avifBytes = Buffer.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6D, 0x69, 0x66, 0x31]);
        return {
          ok: true,
          headers: { get: () => 'image/avif' },
          arrayBuffer: async () => avifBytes.buffer.slice(avifBytes.byteOffset, avifBytes.byteOffset + avifBytes.byteLength)
        };
      }
      const pngBytes = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0]);
      return {
        ok: true,
        headers: { get: () => 'image/png' },
        arrayBuffer: async () => pngBytes.buffer.slice(pngBytes.byteOffset, pngBytes.byteOffset + pngBytes.byteLength)
      };
    },
    console
  };

  vm.runInNewContext(code, sandbox);
  assert.equal(typeof onMessageHandler, 'function');

  const fakeRes = await new Promise((resolve) => {
    onMessageHandler(
      { action: 'FETCH_IMAGE_DATA_URI', url: 'https://lh3.google.com/fake-html' },
      { id: 'ext-id-123' },
      resolve
    );
  });
  assert.equal(fakeRes.success, false);
  assert.match(fakeRes.error, /Firma binaria/i);

  const realRes = await new Promise((resolve) => {
    onMessageHandler(
      { action: 'FETCH_IMAGE_DATA_URI', url: 'https://lh3.google.com/real.png' },
      { id: 'ext-id-123' },
      resolve
    );
  });
  assert.equal(realRes.success, true);
  assert.equal(realRes.mimeType, 'image/png');

  const avifRes = await new Promise((resolve) => {
    onMessageHandler(
      { action: 'FETCH_IMAGE_DATA_URI', url: 'https://lh3.google.com/avif-mif1' },
      { id: 'ext-id-123' },
      resolve
    );
  });
  assert.equal(avifRes.success, true);
  assert.equal(avifRes.mimeType, 'image/avif');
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

test('docx_builder dataUriToUint8Array safely handles malformed base64 in browser mode', () => {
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
  assert.equal(typeof DocxBuilder.buildDocx, 'function');

  // Should not throw on malformed base64 image data URI in attachments and should skip 0-byte media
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
  const entries = zipBuilder.readEntries ? zipBuilder.readEntries(bytes) : [];
  assert.equal(entries.some(e => e.name.startsWith('word/media/')), false);
});
