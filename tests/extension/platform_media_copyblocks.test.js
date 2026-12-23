'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const MultiPlatform = require('../../extension/src/platforms/multi_platform_adapter.js');
const PdfBuilder = require('../../extension/src/core/portability/pdf_builder.js');
const DocxBuilder = require('../../extension/src/core/portability/docx_builder.js');
const HtmlBuilder = require('../../extension/src/core/portability/html_builder.js');
const DocumentModel = require('../../extension/src/core/portability/document_model.js');
const { parseZip } = require('../../extension/src/core/portability/zip_builder.js');

test('Gemini/Claude: captura imágenes dentro de <button>, Shadow DOM, <canvas> y <svg> de gráficas excluyendo avatares e iconos UI', () => {
  const mkEl = (tag, attrs = {}, children = [], extra = {}) => {
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      className: attrs.class || '',
      children,
      childNodes: children,
      textContent: extra.textContent || '',
      outerHTML: extra.outerHTML || `<${tag}></${tag}>`,
      shadowRoot: extra.shadowRoot || null,
      naturalWidth: extra.naturalWidth || 0,
      naturalHeight: extra.naturalHeight || 0,
      width: extra.width || 0,
      height: extra.height || 0,
      complete: true,
      toDataURL: extra.toDataURL,
      getAttribute: (k) => (Object.hasOwn(attrs, k) ? attrs[k] : null),
      closest: (sel) => {
        if (extra.insideAvatar && sel.includes('bard-avatar')) return {};
        if (extra.insideButton && sel.split(',').some(s => s.trim() === 'button')) return {};
        return null;
      },
      querySelector: () => null,
      querySelectorAll: (sel) => {
        const wanted = sel.split(',').map(s => s.trim().toLowerCase());
        const out = [];
        const walk = (n) => {
          if (!n) return;
          for (const c of (n.children || [])) {
            if (wanted.includes('*') || wanted.includes((c.tagName || '').toLowerCase()) ||
                (c.getAttribute && wanted.some(w => w.startsWith('[') && c.getAttribute('data-testid') === 'chat-message-content'))) {
              out.push(c);
            }
            if (c.shadowRoot) out.push(...c.shadowRoot.querySelectorAll(sel));
            walk(c);
          }
        };
        walk(el);
        return out;
      }
    };
    return el;
  };

  const clickableImg = mkEl('img', { src: 'https://lh3.googleusercontent.com/gg/chart1.png', width: '512', height: '384', alt: 'Gráfica ventas' }, [], { insideButton: true });
  const avatarImg = mkEl('img', { src: 'https://lh3.googleusercontent.com/a/avatar.png', width: '32', height: '32' }, [], { insideAvatar: true });
  const shadowImg = mkEl('img', { src: 'blob:https://gemini.google.com/1234-5678', width: '400', height: '300', alt: 'Shadow img' });
  const shadowHost = mkEl('generated-image', {}, [], { shadowRoot: mkEl('div', {}, [shadowImg]) });
  const chartCanvas = mkEl('canvas', { width: '420', height: '260', 'aria-label': 'Gráfica Canvas' }, [], {
    width: 420,
    height: 260,
    toDataURL: () => 'data:image/png;base64,iVBORw0KGgo='
  });
  const chartSvg = mkEl('svg', { width: '360', height: '220', 'aria-label': 'Gráfica SVG' }, [], {
    outerHTML: '<svg width="360" height="220"><rect width="100" height="100"/></svg>'
  });
  const smallUiSvg = mkEl('svg', { width: '16', height: '16' }, [], { outerHTML: '<svg width="16" height="16"></svg>' });

  const msgNode = mkEl('model-response', {}, [clickableImg, avatarImg, shadowHost, chartCanvas, chartSvg, smallUiSvg], {
    textContent: 'Aquí tienes la gráfica solicitada.'
  });
  const doc = {
    title: 'Gráficas - Gemini',
    querySelectorAll: () => [msgNode]
  };

  const conv = MultiPlatform.extractGeminiDom(doc, 'https://gemini.google.com/app/abc123');
  assert.equal(conv.messages.length, 1);
  const atts = conv.messages[0].attachments;
  assert.equal(atts.length, 4, 'Debe capturar img en button, img en shadowRoot, canvas y svg grande, excluyendo avatar e icono: ' + JSON.stringify(atts.map(a => ({ t: a.sourceType, u: a.sourceURL }))));
  assert.equal(atts[0].sourceURL, 'https://lh3.googleusercontent.com/gg/chart1.png');
  assert.equal(atts[1].sourceURL, 'blob:https://gemini.google.com/1234-5678');
  assert.equal(atts[2].sourceType, 'gemini-dom-canvas');
  assert.equal(atts[2].dataURI, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(atts[3].sourceType, 'gemini-dom-svg');
  assert.ok(atts[3].rawSvg && atts[3].rawSvg.includes('xmlns="http://www.w3.org/2000/svg"'));
});

test('Service Worker FETCH_IMAGE_DATA_URI valida remitente, HTTPS, host permitido y rechaza dominios externos', async () => {
  const swCode = fs.readFileSync(path.resolve(__dirname, '../../extension/src/background/service_worker.js'), 'utf8');
  let onMsg = null;
  const sandbox = {
    console,
    Promise,
    URL,
    AbortController,
    setTimeout,
    clearTimeout,
    btoa: (str) => Buffer.from(str, 'binary').toString('base64'),
    importScripts: () => {},
    LinerDB: class { async open() { return this; } },
    fetch: async () => ({
      ok: true,
      headers: { get: (h) => h.toLowerCase() === 'content-type' ? 'image/png' : '8' },
      arrayBuffer: async () => Uint8Array.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).buffer
    }),
    chrome: {
      runtime: {
        id: 'ext-1',
        onInstalled: { addListener: () => {} },
        onMessage: { addListener: (fn) => { onMsg = fn; } },
        getURL: p => p
      },
      tabs: { create: () => {} }
    }
  };
  vm.runInNewContext(swCode, sandbox);

  const denied = await new Promise(resolve => onMsg({ action: 'FETCH_IMAGE_DATA_URI', url: 'https://evil.example/x.png' }, { id: 'ext-1' }, resolve));
  assert.equal(denied.success, false);

  const ok = await new Promise(resolve => onMsg({ action: 'FETCH_IMAGE_DATA_URI', url: 'https://lh3.googleusercontent.com/gg/img.png' }, { id: 'ext-1' }, resolve));
  assert.equal(ok.success, true);
  assert.match(ok.dataURI, /^data:image\/png;base64,/);
});

test('ChatGPT bloques de texto copiable: extrae líneas limpias sin "Copiar código" y exporta como TEXTO COPIABLE en PDF/DOCX/HTML/DocumentModel', async () => {
  const conv = {
    canonicalId: 'conv_copy_1',
    title: 'Texto para copiar',
    source: { platform: 'chatgpt', conversationId: 'copy_1' },
    messages: [{
      id: 'm1',
      role: 'assistant',
      content: {
        text: 'Aquí tienes el texto listo:\n\n```text\nHola equipo, les comparto la propuesta final para revisar esta semana.\n```'
      }
    }]
  };

  const pdfBytes = PdfBuilder.buildPdf(conv);
  const pdfStr = Buffer.from(pdfBytes).toString('latin1');
  assert.match(pdfStr, /TEXTO COPIABLE/);
  assert.doesNotMatch(pdfStr, /CODIGO \[TEXT\]/);

  const docxFiles = parseZip(DocxBuilder.buildDocx(conv));
  const docXml = Buffer.from(docxFiles['word/document.xml']).toString('utf8');
  assert.match(docXml, /TEXTO COPIABLE/);

  const html = HtmlBuilder.buildStandaloneHtml(conv);
  assert.match(html, /Texto copiable/);
  assert.match(html, /class="l-copy-btn"/);
  assert.doesNotMatch(html.replace(/<script>[\s\S]*?<\/script>/gi, ''), /\bonclick=/i);

  const prepared = await DocumentModel.prepare([conv], { title: 'Doc' });
  assert.match(prepared.html, /word-break:normal/);
  assert.match(prepared.html, /language-text/);
});

test('P2 fixes: PDF preserva indentación y espacios en TEXTO COPIABLE; SVGs distintos generan IDs únicos por contenido', () => {
  const indented = {
    canonicalId: 'conv_indent',
    title: 'Indentación',
    source: { platform: 'chatgpt', conversationId: 'indent' },
    messages: [{
      id: 'm1',
      role: 'assistant',
      content: { text: '```text\n    linea   con   espacios\n```' }
    }]
  };
  const pdfStr = Buffer.from(PdfBuilder.buildPdf(indented)).toString('latin1');
  assert.match(pdfStr, /    linea   con   espacios/);

  const mkSvgDoc = (pathD) => ({
    title: 'SVG - Gemini',
    querySelectorAll: () => [{
      nodeType: 1,
      tagName: 'MODEL-RESPONSE',
      className: '',
      textContent: '',
      children: [],
      childNodes: [],
      querySelector: () => null,
      querySelectorAll: (sel) => sel.includes('svg') || sel === '*' ? [{
        nodeType: 1,
        tagName: 'SVG',
        outerHTML: `<svg width="200" height="120"><path d="${pathD}"/></svg>`,
        getAttribute: (k) => (k === 'width' ? '200' : k === 'height' ? '120' : null),
        closest: () => null
      }] : []
    }]
  });
  const c1 = MultiPlatform.extractGeminiDom(mkSvgDoc('M0 0 L10 10'), 'https://gemini.google.com/app/c1');
  const c2 = MultiPlatform.extractGeminiDom(mkSvgDoc('M0 0 L99 99'), 'https://gemini.google.com/app/c2');
  assert.notEqual(c1.messages[0].attachments[0].id, c2.messages[0].attachments[0].id);
});

test('P2 ronda 2: PDF envuelve 100 W en TEXTO COPIABLE sin rebasar ancho A4; SVG reemplaza var()/currentColor con !important', () => {
  const wideConv = {
    canonicalId: 'conv_wide_w',
    title: 'Ancho Helvetica',
    source: { platform: 'chatgpt', conversationId: 'wide_w' },
    messages: [{
      id: 'm1',
      role: 'assistant',
      content: { text: `\`\`\`text\n${'W'.repeat(100)}\n\`\`\`` }
    }]
  };
  const pdfStr = Buffer.from(PdfBuilder.buildPdf(wideConv)).toString('latin1');
  const wRuns = pdfStr.match(/\(W+\) Tj/g) || [];
  assert.ok(wRuns.length >= 2, `Se esperaba salto en múltiples líneas, recibido: ${wRuns.length}`);
  for (const run of wRuns) {
    const count = run.replace(/[^W]/g, '').length;
    assert.ok(count <= 55, `Línea con ${count} W rebasa el ancho A4 de Helvetica 9.5pt`);
  }

  for (const [ch, maxPerLine] of [['Ó', 65], ['Æ', 49]]) {
    const chConv = {
      canonicalId: `conv_wide_${ch}`,
      title: `Ancho ${ch}`,
      source: { platform: 'chatgpt', conversationId: `wide_${ch}` },
      messages: [{ id: 'm1', role: 'assistant', content: { text: `\`\`\`text\n${ch.repeat(100)}\n\`\`\`` } }]
    };
    const chPdf = Buffer.from(PdfBuilder.buildPdf(chConv)).toString('latin1');
    const escaped = ch === 'Ó' ? '\\\\323' : '\\\\306';
    const runs = chPdf.match(new RegExp(`\\((?:${escaped})+\\) Tj`, 'g')) || [];
    assert.ok(runs.length >= 2, `Se esperaba salto en múltiples líneas para ${ch}`);
    for (const run of runs) {
      const count = (run.match(new RegExp(escaped, 'g')) || []).length;
      assert.ok(count <= maxPerLine, `Línea con ${count} ${ch} rebasa el ancho A4`);
    }
  }

  for (const ch of ['Œ', '‰', '™', 'œ']) {
    const chConv = {
      canonicalId: `conv_wide_u_${ch.codePointAt(0)}`,
      title: `Ancho U+${ch.codePointAt(0)}`,
      source: { platform: 'chatgpt', conversationId: `wide_u_${ch.codePointAt(0)}` },
      messages: [{ id: 'm1', role: 'assistant', content: { text: `\`\`\`text\n${ch.repeat(100)}\n\`\`\`` } }]
    };
    const chPdf = Buffer.from(PdfBuilder.buildPdf(chConv)).toString('latin1');
    const tag = `\\[U\\+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}\\]`;
    const runs = chPdf.match(new RegExp(`\\((?:${tag})+\\) Tj`, 'g')) || [];
    assert.ok(runs.length >= 9, `Se esperaba salto en >=9 líneas para ${ch}, recibido ${runs.length}`);
    for (const run of runs) {
      const count = (run.match(new RegExp(tag, 'g')) || []).length;
      assert.ok(count <= 12, `Línea con ${count} ${ch} ([U+XXXX]) rebasa el ancho A4`);
    }
  }

  const origGetComputedStyle = global.getComputedStyle;
  try {
    global.getComputedStyle = () => ({
      getPropertyValue: (p) => (p === 'stroke' ? 'rgb(255, 0, 0)' : p === 'fill' ? 'none' : '')
    });
    let appliedStyle = 'stroke: var(--chart-red); fill: currentColor; transform: translate(1px)';
    const mkNode = () => ({
      nodeType: 1,
      tagName: 'SVG',
      getAttribute: (k) => (k === 'width' ? '200' : k === 'height' ? '120' : k === 'style' ? appliedStyle : null),
      setAttribute: (k, v) => { if (k === 'style') appliedStyle = v; },
      querySelectorAll: () => [],
      cloneNode: () => ({
        nodeType: 1,
        tagName: 'SVG',
        getAttribute: (k) => (k === 'style' ? appliedStyle : null),
        setAttribute: (k, v) => { if (k === 'style') appliedStyle = v; },
        querySelectorAll: () => [],
        get outerHTML() { return `<svg width="200" height="120" style="${appliedStyle}"></svg>`; }
      }),
      closest: () => null
    });
    const svgDoc = {
      title: 'SVG CSS - Gemini',
      querySelectorAll: () => [{
        nodeType: 1,
        tagName: 'MODEL-RESPONSE',
        className: '',
        textContent: '',
        children: [],
        childNodes: [],
        querySelector: () => null,
        querySelectorAll: (sel) => (sel.includes('svg') || sel === '*' ? [mkNode()] : [])
      }]
    };
    const res = MultiPlatform.extractGeminiDom(svgDoc, 'https://gemini.google.com/app/svgcss');
    const rawSvg = res.messages[0].attachments[0].rawSvg;
    assert.match(rawSvg, /stroke:\s*rgb\(255,\s*0,\s*0\)\s*!important/);
    assert.match(rawSvg, /fill:\s*none\s*!important/);
    assert.match(rawSvg, /transform:\s*translate\(1px\)/);
    assert.doesNotMatch(rawSvg, /var\(--chart-red\)/);
    assert.doesNotMatch(rawSvg, /currentColor/);
  } finally {
    global.getComputedStyle = origGetComputedStyle;
  }
});

test('Gemini: excluye logos Google/Gemini, sparkles y step-markers incluso en tablas/cards sin bloquear gráficas reales', () => {
  const mkNode = (tag, attrs = {}, children = [], extra = {}) => ({
    nodeType: 1,
    tagName: tag.toUpperCase(),
    className: attrs.class || '',
    children,
    childNodes: children,
    textContent: extra.textContent || '',
    outerHTML: extra.outerHTML || `<${tag}></${tag}>`,
    width: extra.width || 0,
    height: extra.height || 0,
    complete: true,
    toDataURL: extra.toDataURL,
    getAttribute: (k) => (Object.hasOwn(attrs, k) ? attrs[k] : null),
    closest: (sel) => (extra.insideStepMarker && sel.includes('.step-marker') ? {} : null),
    querySelector: () => null,
    querySelectorAll: (sel) => {
      const wanted = sel.split(',').map(s => s.trim().toLowerCase());
      const out = [];
      const walk = (n) => {
        for (const c of (n.children || [])) {
          if (wanted.includes('*') || wanted.includes((c.tagName || '').toLowerCase())) out.push(c);
          walk(c);
        }
      };
      walk({ children });
      return out;
    }
  });

  const googleLogo = mkNode('img', { src: 'https://www.gstatic.com/images/branding/googlelogo/2x/googlelogo_color_92x30dp.png', alt: 'Google' });
  const sparkleImg = mkNode('img', { src: 'https://www.gstatic.com/lamda/images/gemini-sparkle-v2.png', alt: 'Gemini Sparkle' });
  const stepMarkerImg = mkNode('img', { src: 'https://lh3.googleusercontent.com/gg/step-icon.png', width: '64', height: '64' }, [], { insideStepMarker: true });
  const realChartImg = mkNode('img', { src: 'https://lh3.googleusercontent.com/gg/real_chart_99.png', width: '480', height: '300', alt: 'Ventas Q4' });
  const realCanvas = mkNode('canvas', { width: '400', height: '240', 'aria-label': 'Canvas Q4' }, [], {
    width: 400,
    height: 240,
    toDataURL: () => 'data:image/png;base64,iVBORw0KGgo='
  });
  const realSvg = mkNode('svg', { width: '320', height: '200', 'aria-label': 'SVG Q4' }, [], {
    outerHTML: '<svg width="320" height="200"><rect width="80" height="80"/></svg>'
  });

  const tableCell = mkNode('td', {}, [googleLogo, sparkleImg, stepMarkerImg, realChartImg, realCanvas, realSvg], {
    textContent: 'Ventas Q4: $120k'
  });
  const table = mkNode('table', {}, [mkNode('tr', {}, [tableCell])]);
  const msgNode = mkNode('model-response', {}, [table], { textContent: 'Resumen de tabla y gráfica' });

  const doc = {
    title: 'Tabla y Gráfica - Gemini',
    querySelectorAll: () => [msgNode]
  };
  const conv = MultiPlatform.extractGeminiDom(doc, 'https://gemini.google.com/app/table1');
  assert.equal(conv.messages.length, 1);
  const atts = conv.messages[0].attachments;
  assert.equal(atts.length, 3, 'Solo debe capturar la gráfica lh3/gg, canvas y svg; nunca logos/sparkles/step-markers');
  assert.equal(atts[0].sourceURL, 'https://lh3.googleusercontent.com/gg/real_chart_99.png');
  assert.equal(atts[1].sourceType, 'gemini-dom-canvas');
  assert.equal(atts[2].sourceType, 'gemini-dom-svg');
});
