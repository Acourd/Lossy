/**
 * Lossy — Multi-Platform Adapter (ChatGPT, Claude.ai, Gemini)
 * Detección unificada de plataforma y extracción DOM limpia (incluyendo tablas Markdown,
 * filtrado de trazas de pensamiento/UI chrome e imágenes) a Modelo Canónico Lossy.
 * 100% local-first, zero-dependencies. Dual Browser/Node.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.Lossy = root.Lossy || {};
    root.Lossy.MultiPlatform = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function detectPlatform(url) {
    const raw = String(url || '').trim();
    if (!raw) return null;
    let parsed;
    try {
      parsed = new URL(raw);
    } catch (_) {
      return null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname || '';
    if (host === 'chatgpt.com' || host === 'chat.openai.com') {
      const m = pathname.match(/\/c\/([a-zA-Z0-9_-]+)(?:\/|$)/);
      return { platform: 'chatgpt', label: 'ChatGPT', conversationId: m ? m[1] : null };
    }
    if (host === 'claude.ai') {
      const m = pathname.match(/\/chat\/([a-zA-Z0-9_-]+)(?:\/|$)/);
      return { platform: 'claude', label: 'Claude', conversationId: m ? m[1] : null };
    }
    if (host === 'gemini.google.com') {
      const m = pathname.match(/\/(?:app|gem\/[^/]+)\/([a-zA-Z0-9_-]+)(?:\/|$)/);
      return { platform: 'gemini', label: 'Gemini', conversationId: m ? m[1] : null };
    }
    return null;
  }

  function isIgnoredUiNode(node) {
    if (!node || node.nodeType !== 1) return false;
    const tag = (node.tagName || '').toLowerCase();
    if ([
      'button', 'nav', 'svg', 'style', 'script', 'mat-icon',
      'model-thoughts', 'thought-header', 'sources-carousel',
      'sources-carousel-inline', 'response-footer', 'message-actions',
      'tts-control', 'thumb-up-button', 'thumb-down-button', 'copy-button',
      'bard-avatar', 'user-profile-picture', 'gem-icon',
      'export-to-sheets-button', 'table-footer'
    ].includes(tag)) {
      return true;
    }
    const cls = typeof node.className === 'string' ? node.className : '';
    if (/(?:^|\s)(?:cdk-visually-hidden|sr-only|visually-hidden|thoughts-container|thoughts-header|thinking-container|thinking-panel|thought-summary|search-chip|grounding-attributions|response-container-footer|query-header|avatar-container|code-block-decoration|table-footer|export-sheets-button|step-marker)(?:\s|$)/i.test(cls)) {
      return true;
    }
    const ariaHidden = node.getAttribute ? node.getAttribute('aria-hidden') : null;
    if (ariaHidden === 'true' && tag !== 'div' && tag !== 'section') return true;
    return false;
  }

  function serializeTableToMarkdown(tableNode) {
    const trNodes = tableNode.querySelectorAll ? Array.from(tableNode.querySelectorAll('tr')) : [];
    if (!trNodes.length) return '';

    const grid = [];
    for (let rIdx = 0; rIdx < trNodes.length; rIdx++) {
      const tr = trNodes[rIdx];
      const cellNodes = tr.querySelectorAll ? Array.from(tr.querySelectorAll('th, td')) : [];
      if (!cellNodes.length) continue;
      if (!grid[rIdx]) grid[rIdx] = [];
      let colCursor = 0;
      for (const cell of cellNodes) {
        while (grid[rIdx][colCursor] !== undefined) colCursor++;
        const raw = serializeDomToMarkdown(cell)
          .replace(/\r?\n+/g, ' ')
          .replace(/\s+/g, ' ')
          .replace(/\|/g, '\\|')
          .trim();
        const colspan = Math.max(1, Math.min(20, parseInt(cell.getAttribute?.('colspan') || '1', 10) || 1));
        const rowspan = Math.max(1, Math.min(50, parseInt(cell.getAttribute?.('rowspan') || '1', 10) || 1));
        for (let dr = 0; dr < rowspan; dr++) {
          if (!grid[rIdx + dr]) grid[rIdx + dr] = [];
          for (let dc = 0; dc < colspan; dc++) {
            grid[rIdx + dr][colCursor + dc] = (dr === 0 && dc === 0) ? raw : '';
          }
        }
        colCursor += colspan;
      }
    }

    const rows = grid.filter(r => Array.isArray(r) && r.length > 0);
    if (!rows.length) return '';
    let colCount = 0;
    for (const r of rows) if (r.length > colCount) colCount = r.length;
    const padRow = r => {
      const out = Array.from({ length: colCount }, (_, idx) => r[idx] ?? '');
      return `| ${out.join(' | ')} |`;
    };
    const header = padRow(rows[0]);
    const sep = `| ${Array(colCount).fill('---').join(' | ')} |`;
    const body = rows.slice(1).map(padRow);
    return `\n\n${[header, sep, ...body].join('\n')}\n\n`;
  }

  function maxBacktickRun(str) {
    const s = String(str || '');
    let maxRun = 0;
    let run = 0;
    for (let i = 0; i < s.length; i++) {
      if (s.charCodeAt(i) === 96) {
        run++;
        if (run > maxRun) maxRun = run;
      } else {
        run = 0;
      }
    }
    return maxRun;
  }

  function joinMarkdownParts(parts) {
    let acc = '';
    for (const part of parts) {
      if (!part) continue;
      if (acc.endsWith('`') && part.startsWith('`')) acc += ' ';
      acc += part;
    }
    return acc;
  }

  function extractGeminiCodeBlockLang(codeBlockNode) {
    if (!codeBlockNode || typeof codeBlockNode.querySelector !== 'function') return '';
    const dec = codeBlockNode.querySelector('.code-block-decoration span, .code-block-decoration');
    if (!dec) return '';
    const raw = String(dec.textContent || '')
      .replace(/(?:copiar c[oó]digo|copy code|copiar|copy)/gi, '')
      .trim();
    const m = raw.match(/^([a-zA-Z0-9_+#.-]{1,24})$/);
    return m ? m[1].toLowerCase() : '';
  }

  function serializeDomToMarkdown(node) {
    if (!node) return '';
    if (node.nodeType === 3) return node.textContent || '';
    if (node.getAttribute && node.getAttribute('data-lossy-ui') === 'true') return '';
    if (isIgnoredUiNode(node)) return '';

    const tag = (node.tagName || '').toLowerCase();
    const clsStr = typeof node.className === 'string' ? node.className : '';
    const dataMath = node.getAttribute ? node.getAttribute('data-math') : null;
    if (dataMath && String(dataMath).trim()) {
      const expr = String(dataMath).trim();
      const isBlock = /\bmath-block\b/i.test(clsStr) || tag === 'div';
      return isBlock ? `\n\n$$\n${expr}\n$$\n\n` : `$${expr}$`;
    }
    if (/(?:^|\s)katex(?:\s|$)/i.test(clsStr)) {
      const ann = node.querySelector ? node.querySelector('annotation') : null;
      const mathml = node.querySelector ? node.querySelector('.katex-mathml') : null;
      const htmlEl = node.querySelector ? node.querySelector('.katex-html') : null;
      const expr = String(ann?.textContent || mathml?.textContent || htmlEl?.textContent || node.textContent || '').trim();
      if (!expr) return '';
      const isBlock = Boolean(node.closest && node.closest('.katex-display, .math-block'));
      return isBlock ? `\n\n$$\n${expr}\n$$\n\n` : `$${expr}$`;
    }
    if (tag === 'img') return '';
    if (tag === 'br') return '\n';
    if (tag === 'hr') return '\n\n---\n\n';
    if (tag === 'table') return serializeTableToMarkdown(node);

    if (tag === 'code-block') {
      const pre = node.querySelector ? node.querySelector('pre') : null;
      if (pre) {
        const blockLang = extractGeminiCodeBlockLang(node);
        const serializedPre = serializeDomToMarkdown(pre);
        if (blockLang && /^\n\n(`{3,})\n/.test(serializedPre)) {
          return serializedPre.replace(/^\n\n(`{3,})\n/, `\n\n$1${blockLang}\n`);
        }
        return serializedPre;
      }
    }

    if (tag === 'pre') {
      const cm = node.querySelector ? node.querySelector('.cm-content') : null;
      let rawCode = '';
      if (cm && cm.querySelectorAll) {
        const lines = Array.from(cm.querySelectorAll('.cm-line'));
        rawCode = lines.length ? lines.map(l => l.textContent || '').join('\n') : (cm.textContent || '');
      }
      const code = node.querySelector ? node.querySelector('code') : null;
      const cls = code?.className || '';
      const parentCodeBlock = node.closest ? node.closest('code-block') : null;
      const lang = (cls.match(/language-([\w+#.-]+)/) || [])[1]
        || node.getAttribute?.('data-language')
        || extractGeminiCodeBlockLang(parentCodeBlock)
        || '';
      if (!rawCode) {
        if (code) {
          rawCode = code.textContent || '';
        } else if (node.cloneNode) {
          const clone = node.cloneNode(true);
          if (clone.querySelectorAll) {
            clone.querySelectorAll('button, [role="button"], svg, copy-button, [data-testid*="copy"]').forEach(b => b.remove());
          }
          rawCode = clone.textContent || '';
        } else {
          rawCode = node.textContent || '';
        }
      }
      rawCode = rawCode.replace(/\r\n/g, '\n').replace(/^\n+|\n+$/g, '');
      const fence = '`'.repeat(Math.max(3, maxBacktickRun(rawCode) + 1));
      return `\n\n${fence}${lang}\n${rawCode}\n${fence}\n\n`;
    }

    if (tag === 'ol') {
      let itemNum = 1;
      const items = joinMarkdownParts(Array.from(node.childNodes || []).map(child => {
        if (child && child.nodeType === 1 && (child.tagName || '').toLowerCase() === 'li') {
          const item = joinMarkdownParts(Array.from(child.childNodes || []).map(serializeDomToMarkdown)).trim();
          return item ? `\n${itemNum++}. ${item}` : '';
        }
        return serializeDomToMarkdown(child);
      }));
      return `\n${items}\n`;
    }
    if (tag === 'blockquote') {
      const q = joinMarkdownParts(Array.from(node.childNodes || []).map(serializeDomToMarkdown)).trim();
      if (!q) return '';
      return '\n\n' + q.split('\n').map(line => `> ${line}`).join('\n') + '\n\n';
    }

    const childParts = Array.from(node.childNodes || []).map(serializeDomToMarkdown);
    if (tag === 'code') {
      const cleanCode = childParts.join('').trim();
      if (!cleanCode) return '';
      const delim = '`'.repeat(maxBacktickRun(cleanCode) + 1);
      const needsPad = cleanCode.startsWith('`') || cleanCode.endsWith('`');
      return `${delim}${needsPad ? ' ' : ''}${cleanCode}${needsPad ? ' ' : ''}${delim}`;
    }
    const inner = joinMarkdownParts(childParts);
    if (/^h[1-6]$/.test(tag)) {
      const heading = inner.trim();
      if (!heading || /^(?:tú dijiste|you said|gemini dijo|gemini said|claude said|claude dijo)\b/i.test(heading)) {
        return '';
      }
      return `\n\n${'#'.repeat(Number(tag[1]))} ${heading}\n\n`;
    }
    if (tag === 'li') {
      const item = inner.trim();
      return item ? `\n- ${item}` : '';
    }
    if (tag === 'strong' || tag === 'b') {
      const bold = inner.trim();
      return bold ? `**${bold}**` : '';
    }
    if (tag === 'em' || tag === 'i') {
      const ital = inner.trim();
      return ital ? `*${ital}*` : '';
    }
    if (tag === 'a') {
      const href = node.getAttribute ? (node.getAttribute('href') || '').trim() : '';
      const label = (inner.trim() || href).replace(/[\[\]\r\n]/g, ' ').trim();
      if (/^https?:\/\//i.test(href)) return `[${label}](<${href.replace(/>/g, '%3E')}>)`;
      return label;
    }
    if (['p', 'div', 'ul', 'section', 'article'].includes(tag)) {
      return `\n${inner}\n`;
    }
    return inner;
  }

  function normalizeText(str) {
    return String(str || '')
      .replace(/\r\n/g, '\n')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      // Strip leftover Gemini sr-only prefixes if they appeared in plain text
      .replace(/^(?:Tú dijiste|You said)\s+[^\n]*…\s*\n+/i, '')
      .replace(/^(?:Tú dijiste|You said)\s+/i, '')
      .replace(/^(?:Gemini dijo|Gemini said)\s*\n+/i, '')
      .replace(/\n+Completado\s*$/i, '')
      .trim();
  }

  function extractCodeBlocks(text) {
    const blocks = [];
    const re = /(?:^|\n)(`{3,})([a-zA-Z0-9_\-+#.]*)\n([\s\S]*?)\n\1(?=\n|$)/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      blocks.push({ language: m[2] || 'plaintext', code: m[3] });
    }
    return blocks;
  }

  function querySelectorAllDeep(root, selector) {
    const results = [];
    const seen = new Set();
    const visit = (node) => {
      if (!node || typeof node.querySelectorAll !== 'function') return;
      for (const el of node.querySelectorAll(selector)) {
        if (!seen.has(el)) { seen.add(el); results.push(el); }
      }
      for (const el of node.querySelectorAll('*')) {
        if (el.shadowRoot) visit(el.shadowRoot);
        if ((el.tagName || '').toLowerCase() === 'iframe') {
          try {
            if (el.contentDocument) visit(el.contentDocument);
          } catch (_) {}
        }
      }
    };
    visit(root);
    return results;
  }

  function isContentImage(img) {
    if (!img) return false;
    const src = img.currentSrc || (img.getAttribute ? img.getAttribute('src') : null) || img.src || '';
    if (!src || /avatar|favicon|profile|googleusercontent\.com\/a\/|\/icons?\/|data:image\/svg|gstatic\.com\/images\/branding|fonts\.gstatic\.com|google\.com\/s2\/favicons|googlelogo|\/productlogos\/googleg|(?:bard|gemini)[_-]?sparkle|faviconV2/i.test(src)) return false;
    if (img.closest && img.closest(
      'bard-avatar, user-profile-picture, gem-icon, .step-marker, .avatar-container, message-actions, response-footer, tts-control, copy-button, thumb-up-button, thumb-down-button, nav, [role="toolbar"], model-thoughts, thought-header, sources-carousel, sources-carousel-inline, .thoughts-container, .grounding-attributions, .search-chip, .source-icon'
    )) return false;
    const rect = typeof img.getBoundingClientRect === 'function' ? img.getBoundingClientRect() : null;
    if (rect) {
      if (rect.width === 0 && rect.height === 0) return false;
      if ((rect.width > 0 && rect.width <= 40) || (rect.height > 0 && rect.height <= 40)) return false;
    }
    const w = Number(img.getAttribute?.('width')) || img.naturalWidth || img.width || (rect ? rect.width : 0) || 0;
    const h = Number(img.getAttribute?.('height')) || img.naturalHeight || img.height || (rect ? rect.height : 0) || 0;
    if ((w > 0 && w <= 40) || (h > 0 && h <= 40)) return false;
    const alt = (img.getAttribute?.('alt') || img.getAttribute?.('aria-label') || '').trim();
    if (alt && /^(?:google(?:\s+logo)?|gemini(?:\s+logo|\s+sparkle)?|sparkle|logo|icon|avatar|step[-_\s]?marker)$/i.test(alt) && (w === 0 || w <= 96) && (h === 0 || h <= 96)) return false;
    return true;
  }

  function detectContainerBackgroundColor(el) {
    if (!el || typeof getComputedStyle !== 'function') return null;
    let cur = el;
    let depth = 0;
    while (cur && depth < 8) {
      try {
        const bg = getComputedStyle(cur)?.backgroundColor || '';
        if (bg && bg !== 'transparent' && !/^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/i.test(bg)) {
          return bg;
        }
      } catch (_) {}
      cur = cur.parentElement || cur.parentNode;
      depth++;
    }
    return null;
  }

  function isContentGraphicNode(el) {
    if (!el) return false;
    if (el.closest && el.closest(
      'bard-avatar, user-profile-picture, gem-icon, .step-marker, .avatar-container, message-actions, response-footer, tts-control, copy-button, thumb-up-button, thumb-down-button, nav, [role="toolbar"], model-thoughts, thought-header, sources-carousel, sources-carousel-inline, .thoughts-container, .grounding-attributions, .search-chip, .source-icon'
    )) return false;
    const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
    let w = Number(el.getAttribute?.('width')) || el.width?.baseVal?.value || el.width || (rect ? rect.width : 0) || 0;
    let h = Number(el.getAttribute?.('height')) || el.height?.baseVal?.value || el.height || (rect ? rect.height : 0) || 0;
    if ((!w || !h) && el.getAttribute) {
      const vb = (el.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
      if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
        if (!w) w = vb[2];
        if (!h) h = vb[3];
      }
    }
    return w >= 80 && h >= 60;
  }

  function captureImgSyncDataUri(img) {
    const src = img.currentSrc || (img.getAttribute ? img.getAttribute('src') : null) || img.src || '';
    if (src.startsWith('data:image/')) return src;
    if (typeof document === 'undefined' || !img.complete || !(img.naturalWidth > 0)) return null;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const uri = canvas.toDataURL('image/png');
        if (uri && uri.startsWith('data:image/')) return uri;
      }
    } catch (_) {}
    return null;
  }

  function extractImagesFromNode(node, platform, turnIdx) {
    if (!node || !node.querySelectorAll) return [];
    const capturedEls = new Set();
    const imgs = querySelectorAllDeep(node, 'img').filter(isContentImage);
    const seen = new Set();
    const out = [];
    imgs.forEach((img, iIdx) => {
      const src = img.currentSrc || (img.getAttribute ? img.getAttribute('src') : null) || img.src || '';
      if (!src || seen.has(src)) return;
      seen.add(src);
      capturedEls.add(img);
      const dataURI = captureImgSyncDataUri(img);
      const alt = (img.getAttribute ? img.getAttribute('alt') : '') || '';
      const uriSrc = dataURI || (src.startsWith('data:image/') ? src : '');
      const uriMimeM = uriSrc ? uriSrc.match(/^data:(image\/[a-z0-9+.-]+);/i) : null;
      const urlExtM = typeof src === 'string' && !src.startsWith('data:') && !src.startsWith('blob:') ? src.split('?')[0].split('#')[0].match(/\.(jpe?g|png|webp|gif|avif)$/i) : null;
      const mimeType = (uriMimeM?.[1] || (urlExtM ? `image/${urlExtM[1].toLowerCase().replace('jpg', 'jpeg')}` : 'image/png'))
        .toLowerCase()
        .replace('image/jpg', 'image/jpeg');
      const ext = mimeType === 'image/jpeg' ? 'jpg' : (mimeType.replace('image/', '') || 'png');
      const filename = `${platform}_img_${turnIdx + 1}_${iIdx + 1}.${ext}`;
      out.push({
        id: `att_${platform}_${turnIdx + 1}_${iIdx + 1}`,
        assetId: `att_${platform}_${turnIdx + 1}_${iIdx + 1}`,
        sourceMessageId: `msg_${platform}_${turnIdx + 1}`,
        name: alt || filename,
        filename,
        mimeType,
        kind: 'image',
        sourceType: `${platform}-dom-image`,
        sourceURL: src.startsWith('data:') ? null : src,
        url: src.startsWith('data:') ? null : src,
        dataURI: dataURI || (src.startsWith('data:image/') ? src : null),
        availability: dataURI || src.startsWith('data:image/') ? 'embedded' : 'referenced'
      });
    });

    const canvases = querySelectorAllDeep(node, 'canvas').filter(isContentGraphicNode);
    canvases.forEach((canvas, cIdx) => {
      try {
        if (typeof canvas.toDataURL !== 'function') return;
        let dataURI = null;
        const bgColor = detectContainerBackgroundColor(canvas);
        if (bgColor && typeof document !== 'undefined' && canvas.width > 0 && canvas.height > 0) {
          try {
            const tmp = document.createElement('canvas');
            tmp.width = canvas.width;
            tmp.height = canvas.height;
            const ctx = tmp.getContext('2d');
            if (ctx) {
              ctx.fillStyle = bgColor;
              ctx.fillRect(0, 0, tmp.width, tmp.height);
              ctx.drawImage(canvas, 0, 0);
              dataURI = tmp.toDataURL('image/png');
            }
          } catch (_) {}
        }
        if (!dataURI) dataURI = canvas.toDataURL('image/png');
        if (!dataURI || !dataURI.startsWith('data:image/')) return;
        capturedEls.add(canvas);
        const filename = `${platform}_chart_${turnIdx + 1}_${cIdx + 1}.png`;
        out.push({
          id: `att_${platform}_canvas_${turnIdx + 1}_${cIdx + 1}`,
          assetId: `att_${platform}_canvas_${turnIdx + 1}_${cIdx + 1}`,
          sourceMessageId: `msg_${platform}_${turnIdx + 1}`,
          name: canvas.getAttribute?.('aria-label') || filename,
          filename,
          mimeType: 'image/png',
          kind: 'image',
          sourceType: `${platform}-dom-canvas`,
          sourceURL: null,
          url: null,
          dataURI,
          availability: 'embedded'
        });
      } catch (_) {}
    });

    const svgs = querySelectorAllDeep(node, 'svg').filter(isContentGraphicNode);
    svgs.forEach((svg) => {
      try {
        const rect = typeof svg.getBoundingClientRect === 'function' ? svg.getBoundingClientRect() : null;
        const svgWidth = Math.max(80, Math.round((rect && rect.width > 0 ? rect.width : 0) || Number(svg.getAttribute?.('width')) || 480));
        const svgHeight = Math.max(60, Math.round((rect && rect.height > 0 ? rect.height : 0) || Number(svg.getAttribute?.('height')) || 320));
        const svgBgColor = detectContainerBackgroundColor(svg) || '#ffffff';
        let targetSvg = svg;
        if (typeof svg.cloneNode === 'function' && typeof getComputedStyle === 'function' && svg.querySelectorAll) {
          const cloned = svg.cloneNode(true);
          if (typeof cloned.setAttribute === 'function') {
            cloned.setAttribute('width', String(svgWidth));
            cloned.setAttribute('height', String(svgHeight));
            if (!cloned.getAttribute?.('viewBox')) {
              cloned.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
            }
          }
          const origNodes = [svg, ...Array.from(svg.querySelectorAll('*'))];
          const cloneNodes = [cloned, ...Array.from(cloned.querySelectorAll('*'))];
          const styleProps = [
            'color', 'fill', 'fill-rule', 'stroke', 'stroke-width', 'stroke-dasharray',
            'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity',
            'stroke-opacity', 'stop-color', 'stop-opacity', 'font-family',
            'font-size', 'font-weight', 'text-anchor', 'dominant-baseline',
            'visibility', 'display'
          ];
          const stylePropSet = new Set(styleProps);
          for (let k = 0; k < origNodes.length && k < cloneNodes.length; k++) {
            try {
              const cs = getComputedStyle(origNodes[k]);
              if (!cs) continue;
              const targetNode = cloneNodes[k];
              if (targetNode.style && typeof targetNode.style.setProperty === 'function') {
                for (const prop of styleProps) {
                  const val = cs.getPropertyValue ? cs.getPropertyValue(prop) : cs[prop];
                  if (val) targetNode.style.setProperty(prop, val, 'important');
                }
              } else if (targetNode.setAttribute) {
                const parts = [];
                for (const prop of styleProps) {
                  const val = cs.getPropertyValue ? cs.getPropertyValue(prop) : cs[prop];
                  if (val) parts.push(`${prop}:${val} !important`);
                }
                if (parts.length) {
                  const prevStyle = targetNode.getAttribute('style') || '';
                  const keptPrev = prevStyle
                    .split(';')
                    .map(s => s.trim())
                    .filter(Boolean)
                    .filter(decl => {
                      const colonIdx = decl.indexOf(':');
                      if (colonIdx <= 0) return false;
                      const propName = decl.slice(0, colonIdx).trim().toLowerCase();
                      return !stylePropSet.has(propName);
                    });
                  targetNode.setAttribute('style', [...keptPrev, ...parts].join(';'));
                }
              }
            } catch (_) {}
          }
          targetSvg = cloned;
        }
        let rawSvg = '';
        if (typeof XMLSerializer !== 'undefined') {
          rawSvg = new XMLSerializer().serializeToString(targetSvg);
        } else if (targetSvg.outerHTML) {
          rawSvg = targetSvg.outerHTML;
        }
        if (!rawSvg) return;
        capturedEls.add(svg);
        if (!/xmlns\s*=/.test(rawSvg)) {
          rawSvg = rawSvg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
        }
        const svgHash = stableTurnHash(rawSvg);
        const filename = `${platform}_graphic_${svgHash}.png`;
        out.push({
          id: `att_${platform}_svg_${svgHash}`,
          assetId: `att_${platform}_svg_${svgHash}`,
          sourceMessageId: `msg_${platform}_${turnIdx + 1}`,
          name: svg.getAttribute?.('aria-label') || filename,
          filename,
          mimeType: 'image/png',
          kind: 'image',
          sourceType: `${platform}-dom-svg`,
          sourceURL: null,
          url: null,
          dataURI: null,
          rawSvg,
          svgWidth,
          svgHeight,
          svgBgColor,
          _captureEl: svg,
          availability: 'referenced'
        });
      } catch (_) {}
    });

    // Capture Gemini Rich Response Cards (.rrc-card / .mini-app-container / web-preview) and sandboxed/cross-origin chart iframes
    const visualWidgets = querySelectorAllDeep(
      node,
      '.rrc-card, .mini-app-container, web-preview, iframe, [class*="chart"], [data-test-id*="chart"], [class*="visualization"], [class*="graph-container"], google-chart, chart-renderer, [role="img"], [role="figure"]'
    );
    visualWidgets.forEach((widget, wIdx) => {
      try {
        if (!widget || capturedEls.has(widget)) return;
        const tag = (widget.tagName || '').toLowerCase();
        if (widget.closest && widget.closest('bard-avatar, user-profile-picture, gem-icon, .step-marker, .avatar-container, message-actions, response-footer, nav, [role="toolbar"], model-thoughts, sources-carousel')) return;
        // Skip wrapper or inner elements if an ancestor/descendant visual widget or DOM graphic was already captured
        for (const prev of capturedEls) {
          if (widget.contains && widget.contains(prev)) return;
          if (prev.contains && prev.contains(widget)) return;
        }
        const rect = typeof widget.getBoundingClientRect === 'function' ? widget.getBoundingClientRect() : null;
        if (!rect || rect.width < 150 || rect.height < 100) return;
        if (tag === 'iframe') {
          let hasAccessibleDomGraphic = false;
          try {
            if (widget.contentDocument) {
              const innerGraphics = widget.contentDocument.querySelectorAll('svg, canvas, img');
              for (const g of innerGraphics) {
                if (capturedEls.has(g)) { hasAccessibleDomGraphic = true; break; }
              }
            }
          } catch (_) {}
          if (hasAccessibleDomGraphic) return;
        }
        capturedEls.add(widget);
        const rrcTitle = widget.querySelector ? widget.querySelector('.rrc-title')?.textContent?.trim() : '';
        const filename = `${platform}_chart_view_${turnIdx + 1}_${wIdx + 1}.png`;
        out.push({
          id: `att_${platform}_view_${turnIdx + 1}_${wIdx + 1}`,
          assetId: `att_${platform}_view_${turnIdx + 1}_${wIdx + 1}`,
          sourceMessageId: `msg_${platform}_${turnIdx + 1}`,
          name: rrcTitle || widget.getAttribute?.('aria-label') || widget.getAttribute?.('title') || filename,
          filename,
          mimeType: 'image/png',
          kind: 'image',
          sourceType: `${platform}-visual-widget`,
          sourceURL: null,
          url: null,
          dataURI: null,
          _captureEl: widget,
          availability: 'referenced'
        });
      } catch (_) {}
    });
    return out;
  }

  function stableTurnHash(str) {
    let h1 = 2166136261;
    let h2 = 5381;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 16777619);
      h2 = Math.imul(h2, 33) ^ c;
    }
    return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}_${s.length.toString(36)}`;
  }

  function buildCanonical(platform, label, convId, url, title, turns) {
    const now = new Date().toISOString();
    const safeId = convId || `dom_${Date.now()}`;
    const allAttachments = [];
    const seenTurnKeys = new Map();
    const messages = turns.map((t, idx) => {
      const text = normalizeText(t.text);
      const codeBlocks = extractCodeBlocks(text);
      const attachments = Array.isArray(t.attachments) ? t.attachments : [];
      const baseKey = `${t.role}|${text}|${JSON.stringify(attachments.map(a => a.sourceURL || a.url || a.filename || ''))}`;
      const occ = (seenTurnKeys.get(baseKey) || 0) + 1;
      seenTurnKeys.set(baseKey, occ);
      const msgId = `msg_${platform}_${t.role}_${stableTurnHash(baseKey)}_${occ}`;
      attachments.forEach(a => {
        a.sourceMessageId = msgId;
        allAttachments.push(a);
      });
      return {
        id: msgId,
        role: t.role,
        author: t.role === 'user' ? 'Usuario' : label,
        isConversational: true,
        nodeCategory: t.role,
        timestamp: now,
        createdAt: now,
        text,
        content: { text, codeBlocks, citations: [], attachments },
        codeBlocks,
        attachments,
        references: []
      };
    }).filter(m => m.text.length > 0 || m.attachments.length > 0);

    return {
      canonicalId: `conv_${platform}_${safeId}`,
      title: normalizeText(title) || `Conversación ${label}`,
      source: {
        platform,
        conversationId: safeId,
        url: url || '',
        acquisitionMethod: 'dom-harvest'
      },
      sourcePlatform: platform,
      model: null,
      createdAt: now,
      updatedAt: now,
      messages,
      conversationMessageCount: messages.length,
      visibleMessageCount: messages.length,
      integrity: {
        status: 'partial',
        reason: messages.length > 0 ? 'DOM_ONLY_UNVERIFIED_HISTORY' : 'NO_MESSAGES_VISIBLE',
        notice: messages.length > 0
          ? 'Captura basada en los turnos visibles en el DOM; verifica si existe historial previo sin cargar.'
          : 'No se detectaron mensajes visibles en el DOM.'
      },
      attachments: allAttachments,
      references: []
    };
  }

  function extractClaudeDom(doc, url) {
    const detected = detectPlatform(url) || { platform: 'claude', label: 'Claude', conversationId: null };
    if (!doc || typeof doc.querySelectorAll !== 'function') {
      return buildCanonical('claude', 'Claude', detected.conversationId, url, 'Conversación Claude', []);
    }
    const title = (doc.title || '').replace(/\s*[-–|]\s*Claude\s*$/i, '').trim() || 'Conversación Claude';
    const nodes = Array.from(doc.querySelectorAll(
      '[data-testid="user-message"], [data-testid="chat-message-content"], .font-user-message, .font-claude-message'
    ));

    const seen = new Set();
    const turns = [];
    for (const el of nodes) {
      if (seen.has(el) || nodes.some(other => other !== el && other.contains && other.contains(el))) continue;
      seen.add(el);
      const testId = (el.getAttribute && el.getAttribute('data-testid')) || '';
      const cls = el.className || '';
      const isUser = testId === 'user-message' || /\bfont-user-message\b/.test(cls);
      const turnWrapper = el.closest ? el.closest('[data-testid="conversation-turn"], [data-test-render-count]') : null;
      const mediaRoot = (turnWrapper && !nodes.some(other => other !== el && turnWrapper.contains && turnWrapper.contains(other)))
        ? turnWrapper
        : el;
      const attachments = extractImagesFromNode(mediaRoot, 'claude', turns.length);
      const text = normalizeText(serializeDomToMarkdown(el) || el.textContent || '');
      if (text || attachments.length) turns.push({ role: isUser ? 'user' : 'assistant', text, attachments });
    }

    return buildCanonical('claude', 'Claude', detected.conversationId, url, title, turns);
  }

  function extractGeminiDom(doc, url) {
    const detected = detectPlatform(url) || { platform: 'gemini', label: 'Gemini', conversationId: null };
    if (!doc || typeof doc.querySelectorAll !== 'function') {
      return buildCanonical('gemini', 'Gemini', detected.conversationId, url, 'Conversación Gemini', []);
    }
    const rawDocTitle = (doc.title || '')
      .replace(/^\s*(?:Google\s+)?Gemini\s*$/i, '')
      .replace(/\s*[-–|]\s*(?:Google\s+)?Gemini\s*$/i, '')
      .trim();
    const domTitleEl = typeof doc.querySelector === 'function'
      ? doc.querySelector('[data-test-id="conversation-title"], .conversation-title')
      : null;
    const domTitle = String(domTitleEl?.textContent || '')
      .replace(/^\s*(?:Google\s+)?Gemini\s*$/i, '')
      .trim();
    const nodes = Array.from(doc.querySelectorAll(
      'user-query, model-response, .query-text, .model-response-text'
    ));

    const seen = new Set();
    const turns = [];
    for (const el of nodes) {
      if (seen.has(el) || nodes.some(other => other !== el && other.contains && other.contains(el))) continue;
      seen.add(el);
      const tag = (el.tagName || '').toLowerCase();
      const cls = el.className || '';
      const isUser = tag === 'user-query' || /\bquery-text\b/.test(cls);

      // Prefer the clean inner content container in Gemini to skip thinking traces & headers
      let contentRoot = el;
      if (!isUser && el.querySelector) {
        const innerMd = el.querySelector('message-content .markdown, .model-response-text .markdown, message-content, .model-response-text');
        if (innerMd) contentRoot = innerMd;
      } else if (isUser && el.querySelector) {
        const innerQuery = el.querySelector('.query-text, .user-query-container');
        if (innerQuery) contentRoot = innerQuery;
      }

      // Capture images from the full turn node (uploaded images sit in user-query sibling container)
      const attachments = extractImagesFromNode(el, 'gemini', turns.length);
      const text = normalizeText(serializeDomToMarkdown(contentRoot) || contentRoot.textContent || '');
      if (text || attachments.length) turns.push({ role: isUser ? 'user' : 'assistant', text, attachments });
    }

    let derivedTitle = rawDocTitle || domTitle;
    if (!derivedTitle) {
      const firstUser = turns.find(t => t.role === 'user' && t.text);
      if (firstUser) {
        const firstLine = firstUser.text.split('\n').map(l => l.trim()).find(Boolean) || '';
        derivedTitle = firstLine.length > 80 ? `${firstLine.slice(0, 77).trim()}...` : firstLine;
      }
    }
    const title = derivedTitle || 'Conversación Gemini';

    return buildCanonical('gemini', 'Gemini', detected.conversationId, url, title, turns);
  }

  return {
    detectPlatform,
    serializeDomToMarkdown,
    extractClaudeDom,
    extractGeminiDom
  };
});
