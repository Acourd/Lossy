/**
 * Lossy — Content Script para Claude.ai y Gemini
 * Pasivo, 100% local-first y aislado del script de ChatGPT.
 * Incluye resolución asíncrona de imágenes (fetch autenticado → DataURI) para que
 * las imágenes subidas o generadas en Gemini/Claude se incrusten en PDF, HTML y ZIP.
 */
(function () {
  'use strict';

  if (typeof LossyI18n !== 'undefined') {
    LossyI18n.setLanguage('en');
    try {
      chrome.storage.local.get('lossy.uiLanguage').then(stored => {
        LossyI18n.setLanguage(stored['lossy.uiLanguage'] === 'es' ? 'es' : 'en');
      }).catch(() => {});
    } catch (_) { /* sin API de extensión */ }
  }

  if (typeof window !== 'undefined') {
    if (window.__LOSSY_MULTI_CS_INIT__) return;
    window.__LOSSY_MULTI_CS_INIT__ = true;
  }

  function getAdapter() {
    return globalThis.Lossy?.MultiPlatform || null;
  }

  const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
  const FETCH_TIMEOUT_MS = 10000;
  const MAX_CONCURRENCY = 4;
  const SAFE_RASTER_MIME = /^image\/(?:png|jpe?g|gif|webp|avif)$/i;
  let activeAbortController = null;
  let navGeneration = 0;
  let lastObservedHref = (typeof window !== 'undefined' && window.location) ? window.location.href : '';
  let lastObservedUrlConvId = null;
  let lastDomState = null;
  let pendingNavTransition = false;
  let domObserverInitialized = false;
  let baselineTimer = null;
  const foreignSignaturesByConv = new Map(); // convId -> Set<string>
  const foreignTurnsByConv = new Map();      // convId -> Set<string>

  function canonicalizeImageUrl(rawUrl) {
    try {
      const u = new URL(rawUrl);
      const dropParams = ['w', 'h', 'width', 'height', 'sz', 'size', 'dpr', 'q', 'quality', 'format', 'fm', 'fit'];
      for (const p of dropParams) u.searchParams.delete(p);
      u.searchParams.sort();
      return `${u.origin}${u.pathname}${u.search}`;
    } catch (_) {
      return String(rawUrl || '').split('?')[0];
    }
  }

  function hashFullString64(str) {
    const s = String(str || '');
    let h1 = 0x811c9dc5;
    let h2 = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= (ch + ((i + 1) & 0xff));
      h2 = Math.imul(h2, 0x01000193);
    }
    return `${s.length}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`;
  }

  function extractAttachmentDescriptor(att) {
    if (!att || typeof att !== 'object') return null;
    const rawUrl = String(att.sourceURL || att.url || '').trim();
    const rawData = typeof att.dataURI === 'string' && att.dataURI.trim()
      ? att.dataURI.trim()
      : (typeof att.rawSvg === 'string' && att.rawSvg.trim()
        ? att.rawSvg.trim()
        : (/^data:/i.test(rawUrl) ? rawUrl : ''));
    const d = rawData ? `d:${hashFullString64(rawData)}` : '';
    const u = (!/^data:/i.test(rawUrl) && rawUrl) ? `u:${rawUrl}` : '';
    const uc = (!/^data:/i.test(rawUrl) && rawUrl) ? `uc:${canonicalizeImageUrl(rawUrl)}` : '';
    const fallback = String(att.assetId || att.id || att.filename || att.name || '').trim();
    const f = (!d && !u && fallback) ? `f:${fallback}` : '';
    if (!d && !u && !f) return null;
    return { d, u, uc, f };
  }

  function isSameAttachmentDescriptor(ca, pa, ignoreUnhydratedRemote = false) {
    if (!ca || !pa) return false;
    if (typeof ca === 'string' || typeof pa === 'string') return ca === pa;
    if (ca.d && pa.d) return ca.d === pa.d;
    // Durante pre-hidratación, un adjunto remoto sin DataURI aún debe descargarse antes de juzgarlo por URL
    if (ignoreUnhydratedRemote && !ca.d && ca.u) return false;
    if (ca.u && pa.u && ca.u === pa.u) return true;
    if (ca.uc && pa.uc && ca.uc === pa.uc) return true;
    if (ca.f && pa.f && ca.f === pa.f) return true;
    return false;
  }

  function extractTurnEntries(data) {
    return (data?.messages || [])
      .map(m => {
        const role = String(m?.role || '').toLowerCase();
        const body = String(m?.content?.text || m?.text || '').trim();
        const rawAtts = Array.isArray(m?.attachments)
          ? m.attachments
          : (Array.isArray(m?.content?.attachments) ? m.content.attachments : []);
        const atts = rawAtts.map(extractAttachmentDescriptor).filter(Boolean);
        if (!body && atts.length === 0) return '';
        return JSON.stringify({ r: role, b: body, a: atts });
      })
      .filter(Boolean);
  }

  function computeDomTurnSignature(data) {
    return extractTurnEntries(data).join('\n---\n');
  }

  function recordForeignDom(convId, snap) {
    const key = convId || '__unknown__';
    if (!snap || !snap.signature) return;
    if (!foreignSignaturesByConv.has(key)) foreignSignaturesByConv.set(key, new Set());
    foreignSignaturesByConv.get(key).add(snap.signature);
    if (!foreignTurnsByConv.has(key)) foreignTurnsByConv.set(key, new Set());
    const tSet = foreignTurnsByConv.get(key);
    for (const entry of (snap.turns || [])) {
      if (entry) tSet.add(entry);
    }
    if (foreignSignaturesByConv.size > 25) {
      const oldestKey = foreignSignaturesByConv.keys().next().value;
      foreignSignaturesByConv.delete(oldestKey);
      foreignTurnsByConv.delete(oldestKey);
    }
  }

  function extractSnapshotForHref(href) {
    const adapter = getAdapter();
    if (!adapter || !href) return null;
    const info = adapter.detectPlatform(href);
    if (!info) return null;
    const data = info.platform === 'claude'
      ? adapter.extractClaudeDom(document, href)
      : adapter.extractGeminiDom(document, href);
    const turns = extractTurnEntries(data);
    const sig = turns.join('\n---\n');
    if (!sig) return null;
    return {
      url: href,
      platform: info.platform,
      convId: info.conversationId,
      signature: sig,
      turns
    };
  }

  function normalizeDeclaredConvId(raw) {
    return String(raw || '').trim().replace(/^c_/i, '');
  }

  function isSidebarNavigationNode(node) {
    if (!node || typeof node.closest !== 'function') return false;
    return Boolean(node.closest(
      'nav, aside, bard-sidenav, side-navigation-content, conversations-list, [role="navigation"], [data-test-id="conversations-list"]'
    ));
  }

  function detectDomDeclaredConversationId() {
    if (typeof document === 'undefined' || !document.querySelector) return null;
    const scoped = document.querySelector('main [data-conversation-id], [role="main"] [data-conversation-id], chat-window [data-conversation-id]');
    if (scoped && !isSidebarNavigationNode(scoped)) {
      const val = scoped.getAttribute?.('data-conversation-id');
      if (val && String(val).trim()) return normalizeDeclaredConvId(val);
    }
    const el = document.querySelector('[data-conversation-id]');
    if (el && !isSidebarNavigationNode(el)) {
      const val = el.getAttribute?.('data-conversation-id');
      if (val && String(val).trim()) return normalizeDeclaredConvId(val);
    }
    return null;
  }

  function matchesAnyForeignDom(targetConvId, sig, turns, opts = {}) {
    const ignoreUnhydratedRemote = Boolean(opts.ignoreUnhydratedRemote);
    const domCid = detectDomDeclaredConversationId();
    const domMatchesTarget = Boolean(domCid && targetConvId && domCid === targetConvId);
    if (!turns || turns.length === 0) {
      for (const [cid, sigSet] of foreignSignaturesByConv.entries()) {
        if (targetConvId && cid === targetConvId) continue;
        if (sig && sigSet.has(sig)) return true;
      }
      return false;
    }
    const parseEntry = (entry) => {
      if (typeof entry === 'string' && entry.startsWith('{')) {
        try {
          const parsed = JSON.parse(entry);
          return {
            r: String(parsed.r || '').toLowerCase(),
            b: String(parsed.b || '').trim(),
            a: Array.isArray(parsed.a) ? parsed.a : []
          };
        } catch (_) {}
      }
      const idx = String(entry || '').indexOf(':');
      if (idx === -1) return { r: '', b: String(entry || '').trim(), a: [] };
      return { r: entry.slice(0, idx).toLowerCase(), b: entry.slice(idx + 1).trim(), a: [] };
    };
    const classifyTurnAgainst = (curParsed, prevSet) => {
      let textMatch = false;
      let attMatch = false;
      if (!curParsed.b && curParsed.a.length === 0) return { textMatch, attMatch };
      for (const prevRaw of prevSet) {
        const prevParsed = parseEntry(prevRaw);
        if (curParsed.r && prevParsed.r && curParsed.r !== prevParsed.r) continue;
        if (!attMatch && curParsed.a.length > 0 && prevParsed.a.length > 0 &&
            curParsed.a.some(ca => prevParsed.a.some(pa => isSameAttachmentDescriptor(ca, pa, ignoreUnhydratedRemote)))) {
          attMatch = true;
        }
        if (!textMatch && curParsed.b && prevParsed.b) {
          if (curParsed.b === prevParsed.b ||
              (curParsed.b.length >= 10 && prevParsed.b.length >= 10 &&
               (prevParsed.b.includes(curParsed.b) || curParsed.b.includes(prevParsed.b)))) {
            textMatch = true;
          }
        }
        if (textMatch && attMatch) break;
      }
      return { textMatch, attMatch };
    };
    const parsedTurns = turns.map(parseEntry);
    const hasUnhydratedRemote = ignoreUnhydratedRemote && parsedTurns.some(pt => pt.a.some(ca => ca && !ca.d && ca.u));
    if (!hasUnhydratedRemote) {
      for (const [cid, sigSet] of foreignSignaturesByConv.entries()) {
        if (targetConvId && cid === targetConvId) continue;
        if (sig && sigSet.has(sig)) return true;
      }
    }
    for (const [cid, tSet] of foreignTurnsByConv.entries()) {
      if (targetConvId && cid === targetConvId) continue;
      if (!tSet || tSet.size === 0) continue;
      const matches = parsedTurns.map(pt => classifyTurnAgainst(pt, tSet));
      if (!matches.some(m => m.textMatch || m.attMatch)) continue;
      const hasStaleAiContent = parsedTurns.some((pt, i) => {
        if (pt.r === 'user') return false;
        return matches[i].textMatch || (!pt.b && matches[i].attMatch);
      });
      const hasDistinctFreshAiTurn = parsedTurns.some((pt, i) =>
        pt.r !== 'user' && ((pt.b.length > 0 && !matches[i].textMatch) || (pt.a.length > 0 && !matches[i].attMatch))
      );
      const isGenericShortFiller = (text) => {
        const t = String(text || '').trim();
        if (!t || t.length > 24 || /\d/.test(t)) return false;
        return /^(?:ok(?:ay)?|listo|de nada|con gusto|claro|gracias|perfecto|entendido|sure|done|got it|you'?re welcome|¡?de nada!?|¡?listo!?)[.!?]*$/i.test(t);
      };
      const hasNonGenericStaleAi = parsedTurns.some((pt, i) => {
        if (pt.r === 'user') return false;
        return (matches[i].textMatch && !isGenericShortFiller(pt.b)) || matches[i].attMatch;
      });
      if (domMatchesTarget) {
        // When the container declares the target conversation ID, reject mixed DOM carrying
        // ANY non-generic foreign assistant turn (even short factual replies like dates) or
        // only stale assistant turns; allow only generic short filler alongside a distinct fresh user turn.
        const hasDistinctFreshUserTurn = parsedTurns.some((pt, i) =>
          pt.r === 'user' && ((pt.b.length > 0 && !matches[i].textMatch) || (pt.a.length > 0 && !matches[i].attMatch))
        );
        if (hasNonGenericStaleAi || (hasStaleAiContent && !hasDistinctFreshAiTurn && !hasDistinctFreshUserTurn)) {
          return true;
        }
        continue;
      }
      if (hasStaleAiContent) {
        return true;
      }
      const hasDistinctFreshTurn = parsedTurns.some((pt, i) =>
        (pt.b.length > 0 && !matches[i].textMatch) ||
        (pt.a.length > 0 && !matches[i].attMatch)
      );
      if (!hasDistinctFreshTurn) {
        return true;
      }
    }
    return false;
  }

  function recordCurrentDomBaseline() {
    if (typeof window === 'undefined' || !window.location) return;
    const href = window.location.href || '';
    if (href !== lastObservedHref) return;
    const snap = extractSnapshotForHref(href);
    if (!snap || !snap.convId) return;
    lastObservedUrlConvId = snap.convId;
    if (pendingNavTransition && matchesAnyForeignDom(snap.convId, snap.signature, snap.turns)) {
      return;
    }
    lastDomState = snap;
    recordForeignDom(snap.convId, snap);
  }

  function bumpNavigation(preNavSnap = null) {
    const nextHref = (typeof window !== 'undefined' && window.location) ? (window.location.href || '') : '';
    const nextInfo = getAdapter()?.detectPlatform?.(nextHref);
    const nextConvId = nextInfo?.conversationId || null;
    const prevUrlInfo = lastObservedHref ? getAdapter()?.detectPlatform?.(lastObservedHref) : null;
    const prevConvId = preNavSnap?.convId || prevUrlInfo?.conversationId || lastObservedUrlConvId || null;

    // Only record foreign DOM when navigating away from an identified conversation to a different route.
    // Promoting a root/new-chat URL (/app -> /app/<newId>) must NOT record the new chat's own DOM as foreign.
    if (prevConvId && prevConvId !== nextConvId) {
      if (preNavSnap && preNavSnap.signature && preNavSnap.convId === prevConvId) {
        recordForeignDom(prevConvId, preNavSnap);
        lastDomState = preNavSnap;
      } else if (lastObservedHref && nextHref === lastObservedHref) {
        const fallbackSnap = extractSnapshotForHref(lastObservedHref);
        if (fallbackSnap && fallbackSnap.signature && fallbackSnap.convId === prevConvId) {
          recordForeignDom(prevConvId, fallbackSnap);
          lastDomState = fallbackSnap;
        }
      } else if (lastDomState && lastDomState.convId === prevConvId && lastDomState.signature) {
        recordForeignDom(prevConvId, lastDomState);
      }
    }

    navGeneration++;
    pendingNavTransition = Boolean(prevConvId && prevConvId !== nextConvId);
    if (baselineTimer) {
      clearTimeout(baselineTimer);
      baselineTimer = null;
    }
    if (activeAbortController) {
      try { activeAbortController.abort(); } catch (_) {}
    }
    if (typeof window !== 'undefined' && window.location) {
      lastObservedHref = nextHref;
      lastObservedUrlConvId = nextConvId;
    }
  }

  function checkRouteChanged(preNavSnap = null) {
    if (typeof window === 'undefined' || !window.location) return false;
    const href = window.location.href || '';
    if (href !== lastObservedHref) {
      bumpNavigation(preNavSnap);
      return true;
    }
    return false;
  }

  function initNavigationTracking() {
    if (typeof window === 'undefined') return;
    recordCurrentDomBaseline();
    window.addEventListener('popstate', () => { bumpNavigation(); });
    window.addEventListener('hashchange', () => { bumpNavigation(); });
    if (window.navigation && typeof window.navigation.addEventListener === 'function') {
      window.navigation.addEventListener('navigate', () => { bumpNavigation(); });
    }
    if (typeof history !== 'undefined') {
      for (const method of ['pushState', 'replaceState']) {
        if (typeof history[method] === 'function') {
          try {
            const orig = history[method].bind(history);
            history[method] = function (...args) {
              const prevHref = window.location?.href || '';
              const preSnap = prevHref === lastObservedHref
                ? extractSnapshotForHref(prevHref)
                : null;
              const prevCid = preSnap?.convId || lastObservedUrlConvId || null;
              const res = orig(...args);
              const nextHref = window.location?.href || '';
              const nextCid = getAdapter()?.detectPlatform?.(nextHref)?.conversationId || null;
              if (preSnap && preSnap.signature && prevCid && prevCid !== nextCid) {
                recordForeignDom(prevCid, preSnap);
                lastDomState = { ...preSnap, convId: prevCid };
              }
              checkRouteChanged(preSnap && prevCid ? { ...preSnap, convId: prevCid } : null);
              return res;
            };
          } catch (_) {}
        }
      }
    }
    const scheduleDomBaseline = () => {
      if (baselineTimer) return;
      baselineTimer = setTimeout(() => {
        baselineTimer = null;
        if (checkRouteChanged()) return;
        recordCurrentDomBaseline();
      }, 250);
    };
    if (!domObserverInitialized && typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
      domObserverInitialized = true;
      try {
        const rootNode = document.body || document.documentElement;
        if (rootNode) {
          const observer = new MutationObserver(() => {
            if (checkRouteChanged()) return;
            scheduleDomBaseline();
          });
          observer.observe(rootNode, { childList: true, subtree: true, characterData: true });
        }
      } catch (_) {}
    }
  }

  initNavigationTracking();

  function detectMagicImageMime(b) {
    if (!b || b.length < 3) return null;
    if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47 && b[4] === 0x0D && b[5] === 0x0A && b[6] === 0x1A && b[7] === 0x0A) return 'image/png';
    if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
    if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 && (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61) return 'image/gif';
    if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
    if (b.length >= 16 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
      const boxSize = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
      const boxEnd = boxSize === 0 ? b.length : boxSize;
      if (boxEnd >= 16 && boxEnd <= b.length && ((boxEnd - 16) % 4) === 0) {
        const readFourCC = (off) => String.fromCharCode(b[off], b[off + 1], b[off + 2], b[off + 3]);
        const major = readFourCC(8);
        if (major === 'avif' || major === 'avis') return 'image/avif';
        for (let off = 16; off + 4 <= boxEnd; off += 4) {
          const brand = readFourCC(off);
          if (brand === 'avif' || brand === 'avis') return 'image/avif';
        }
      }
    }
    return null;
  }

  async function fetchAsDataUri(url, externalSignal) {
    if (!url) return null;
    if (/^data:image\/(?:png|jpe?g|gif|webp|avif);base64,/i.test(url)) return { dataURI: url, mimeType: url.slice(5, url.indexOf(';')) };
    if (!/^(?:https:|blob:)/i.test(url)) return null;
    if (/^https:/i.test(url)) {
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
        const pageOrigin = (typeof window !== 'undefined' && window.location) ? window.location.origin : '';
        const host = parsed.hostname.toLowerCase();
        const trustedHost = /(?:^|\.)(?:googleusercontent\.com|gstatic\.com|gemini\.google\.com|lh3\.google\.com|claude\.ai|anthropic\.com|oaiusercontent\.com|chatgpt\.com|openai\.com)$/.test(host);
        if (parsed.origin !== pageOrigin && !trustedHost) return null;
      } catch (_) { return null; }
    }
    const perReq = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const onExternalAbort = () => perReq?.abort();
    if (externalSignal) {
      if (externalSignal.aborted) return null;
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer = perReq ? setTimeout(() => perReq.abort(), FETCH_TIMEOUT_MS) : null;
    try {
      const res = await fetch(url, { credentials: 'include', redirect: 'error', signal: perReq?.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const contentLen = Number(res.headers?.get('content-length') || 0);
      if (contentLen > MAX_IMAGE_BYTES) return null;
      const blob = await res.blob();
      if (!blob || !blob.size || blob.size > MAX_IMAGE_BYTES) return null;
      const declaredMime = String(blob.type || '').split(';')[0].trim().toLowerCase();
      if (declaredMime && !SAFE_RASTER_MIME.test(declaredMime) && declaredMime !== 'application/octet-stream') return null;
      let buf = null;
      if (typeof blob.arrayBuffer === 'function') {
        buf = await blob.arrayBuffer();
      } else if (typeof FileReader !== 'undefined') {
        buf = await new Promise((resolve) => {
          const r = new FileReader();
          const rt = setTimeout(() => resolve(null), 5000);
          r.onloadend = () => { clearTimeout(rt); resolve(r.result instanceof ArrayBuffer ? r.result : null); };
          r.onerror = () => { clearTimeout(rt); resolve(null); };
          r.readAsArrayBuffer(blob);
        });
      }
      if (!buf || !buf.byteLength || buf.byteLength > MAX_IMAGE_BYTES) return null;
      const bytes = new Uint8Array(buf);
      const detectedMime = detectMagicImageMime(bytes);
      if (!detectedMime) return null;
      let dataURI = null;
      if (typeof btoa === 'function') {
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        dataURI = `data:${detectedMime};base64,${btoa(bin)}`;
      } else if (typeof Buffer !== 'undefined') {
        dataURI = `data:${detectedMime};base64,${Buffer.from(bytes).toString('base64')}`;
      } else if (typeof FileReader !== 'undefined') {
        const readTarget = typeof Blob !== 'undefined'
          ? new Blob([bytes], { type: detectedMime })
          : (declaredMime === detectedMime ? blob : null);
        if (readTarget) {
          dataURI = await new Promise((resolve) => {
            const r = new FileReader();
            const rt = setTimeout(() => resolve(null), 5000);
            r.onloadend = () => { clearTimeout(rt); resolve(typeof r.result === 'string' ? r.result : null); };
            r.onerror = () => { clearTimeout(rt); resolve(null); };
            r.readAsDataURL(readTarget);
          });
        }
      }
      return dataURI ? { dataURI, mimeType: detectedMime } : null;
    } catch (_) {
      if (/^https:\/\//i.test(url) && !externalSignal?.aborted && typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
        try {
          const swRes = await new Promise((resolve) => {
            try {
              chrome.runtime.sendMessage({ action: 'FETCH_IMAGE_DATA_URI', url }, (r) => {
                const err = chrome.runtime?.lastError;
                resolve(err ? null : r);
              });
            } catch (_) {
              resolve(null);
            }
          });
          if (swRes && swRes.success && typeof swRes.dataURI === 'string' && SAFE_RASTER_MIME.test(swRes.mimeType || '')) {
            return { dataURI: swRes.dataURI, mimeType: swRes.mimeType };
          }
        } catch (_) {}
      }
      return null;
    } finally {
      if (timer) clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  async function rasterizeSvgToPngDataUri(rawSvg, width, height, bgColor) {
    if (!rawSvg || typeof document === 'undefined' || typeof Image === 'undefined' || typeof URL === 'undefined' || typeof Blob === 'undefined') {
      return null;
    }
    const blob = new Blob([rawSvg], { type: 'image/svg+xml;charset=utf-8' });
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        const t = setTimeout(() => reject(new Error('SVG timeout')), 5000);
        image.onload = () => { clearTimeout(t); resolve(image); };
        image.onerror = () => { clearTimeout(t); reject(new Error('SVG load error')); };
        image.src = objUrl;
      });
      const w = Math.max(80, Math.min(2048, Number(width) || img.naturalWidth || 480));
      const h = Math.max(60, Math.min(2048, Number(height) || img.naturalHeight || 320));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = (typeof bgColor === 'string' && bgColor.trim()) ? bgColor.trim() : '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const uri = canvas.toDataURL('image/png');
      return uri && uri.startsWith('data:image/png') ? uri : null;
    } catch (_) {
      return null;
    } finally {
      try { URL.revokeObjectURL(objUrl); } catch (_) {}
    }
  }

  function findScrollableAncestor(el) {
    let cur = el?.parentElement || null;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      try {
        const cs = typeof getComputedStyle === 'function' ? getComputedStyle(cur) : null;
        if (cs && /(?:auto|scroll)/.test(cs.overflowY || '') && cur.scrollHeight > cur.clientHeight + 20) {
          return cur;
        }
      } catch (_) {}
      cur = cur.parentElement;
    }
    return null;
  }

  let lastVisibleCaptureAt = 0;

  async function sleepAbortable(ms, signal) {
    if (ms <= 0 || signal?.aborted) return;
    await new Promise((resolve) => {
      const t = setTimeout(() => {
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      const onAbort = () => { clearTimeout(t); resolve(); };
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  async function requestVisibleTabCapture(signal, expectedUrl) {
    if (signal?.aborted) return { success: false, error: 'Abortado' };
    const waitMs = Math.max(0, 600 - (Date.now() - lastVisibleCaptureAt));
    if (waitMs > 0) await sleepAbortable(waitMs, signal);
    if (signal?.aborted) return { success: false, error: 'Abortado' };
    const targetUrl = expectedUrl || (typeof window !== 'undefined' && window.location ? window.location.href : '');
    const attempt = () => new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ action: 'CAPTURE_VISIBLE_TAB', expectedUrl: targetUrl }, (r) => {
          const err = chrome.runtime?.lastError;
          resolve(err ? { success: false, error: err.message } : (r || { success: false, error: 'Sin respuesta' }));
        });
      } catch (e) {
        resolve({ success: false, error: e.message });
      }
    });
    lastVisibleCaptureAt = Date.now();
    let res = await attempt();
    if (!res.success && !signal?.aborted && /MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND|quota/i.test(String(res.error || ''))) {
      await sleepAbortable(650, signal);
      if (signal?.aborted) return { success: false, error: 'Abortado' };
      lastVisibleCaptureAt = Date.now();
      res = await attempt();
    }
    return res;
  }

  async function captureElementRegionDataUri(el, signal) {
    if (signal?.aborted) return null;
    if (!el || typeof el.getBoundingClientRect !== 'function' || typeof document === 'undefined' || typeof Image === 'undefined') {
      return null;
    }
    if (document.visibilityState && document.visibilityState !== 'visible') return null;
    if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
      return null;
    }
    const startHref = typeof window !== 'undefined' && window.location ? window.location.href : '';
    try {
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      }
      await sleepAbortable(200, signal);
      if (signal?.aborted || (document.visibilityState && document.visibilityState !== 'visible')) return null;
      if ((typeof window !== 'undefined' && window.location ? window.location.href : '') !== startHref) return null;
      const vw = window.innerWidth || document.documentElement?.clientWidth || 0;
      const vh = window.innerHeight || document.documentElement?.clientHeight || 0;
      let rect = el.getBoundingClientRect();
      // Keep chart card clear of Gemini's floating bottom prompt bar (~120px)
      if (vh > 300 && rect && rect.bottom > vh - 120 && rect.top > 80) {
        const scroller = findScrollableAncestor(el);
        const shift = Math.min(rect.top - 72, rect.bottom - (vh - 125));
        if (scroller && shift > 0) {
          scroller.scrollTop += shift;
          await sleepAbortable(120, signal);
          if (signal?.aborted || (document.visibilityState && document.visibilityState !== 'visible')) return null;
          if ((typeof window !== 'undefined' && window.location ? window.location.href : '') !== startHref) return null;
        }
      }

      const capRes = await requestVisibleTabCapture(signal, startHref);
      if (signal?.aborted || (document.visibilityState && document.visibilityState !== 'visible')) return null;
      if ((typeof window !== 'undefined' && window.location ? window.location.href : '') !== startHref) return null;
      if (!capRes || !capRes.success || typeof capRes.dataURI !== 'string') {
        console.warn('[Lossy] CAPTURE_VISIBLE_TAB falló:', capRes?.error || 'desconocido');
        return null;
      }
      if (!capRes.capturedUrl || capRes.capturedUrl !== startHref) {
        return null;
      }

      // Re-measure right after capture to ensure geometry didn't drift during throttle wait
      rect = el.getBoundingClientRect();
      if (!rect || rect.width < 40 || rect.height < 40) return null;
      const cropLeft = Math.max(0, rect.left);
      const cropTop = Math.max(0, rect.top);
      const cropRight = vw > 0 ? Math.min(vw, rect.right) : rect.right;
      const cropBottom = vh > 0 ? Math.min(vh, rect.bottom) : rect.bottom;
      const cropW = cropRight - cropLeft;
      const cropH = cropBottom - cropTop;
      if (cropW < 40 || cropH < 40) return null;

      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        const t = setTimeout(() => reject(new Error('Tab capture decode timeout')), 5000);
        image.onload = () => { clearTimeout(t); resolve(image); };
        image.onerror = () => { clearTimeout(t); reject(new Error('Tab capture decode error')); };
        image.src = capRes.dataURI;
      });

      const scaleX = vw > 0 ? (img.naturalWidth / vw) : (window.devicePixelRatio || 1);
      const scaleY = vh > 0 ? (img.naturalHeight / vh) : (window.devicePixelRatio || 1);
      const sx = Math.max(0, Math.round(cropLeft * scaleX));
      const sy = Math.max(0, Math.round(cropTop * scaleY));
      const sw = Math.min(img.naturalWidth - sx, Math.max(1, Math.round(cropW * scaleX)));
      const sh = Math.min(img.naturalHeight - sy, Math.max(1, Math.round(cropH * scaleY)));
      if (sw < 20 || sh < 20) return null;

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const uri = canvas.toDataURL('image/png');
      return uri && uri.startsWith('data:image/png') ? uri : null;
    } catch (err) {
      console.warn('[Lossy] captureElementRegionDataUri error:', err?.message || err);
      return null;
    }
  }

  async function hydrateConversationImages(conv, signal) {
    if (!conv || !Array.isArray(conv.messages)) return conv;
    const allAtts = [];
    const pending = [];
    const visualPending = [];
    for (const msg of conv.messages) {
      const atts = Array.isArray(msg.attachments) ? msg.attachments : [];
      for (const att of atts) {
        allAtts.push(att);
        if (!att.dataURI && (att.sourceURL || att.rawSvg)) pending.push(att);
        else if (!att.dataURI && att._captureEl) visualPending.push(att);
      }
    }
    let cursor = 0;
    const workers = Math.min(MAX_CONCURRENCY, pending.length);
    await Promise.all(Array.from({ length: workers }, async () => {
      while (cursor < pending.length) {
        if (signal?.aborted) break;
        const att = pending[cursor++];
        if (att.rawSvg) {
          const pngUri = await rasterizeSvgToPngDataUri(att.rawSvg, att.svgWidth, att.svgHeight, att.svgBgColor);
          if (pngUri) {
            att.dataURI = pngUri;
            att.mimeType = 'image/png';
            att.availability = 'embedded';
          } else if (att._captureEl) {
            visualPending.push(att);
          }
          delete att.rawSvg;
          delete att.svgWidth;
          delete att.svgHeight;
          delete att.svgBgColor;
          if (att.dataURI) delete att._captureEl;
          continue;
        }
        const hydrated = await fetchAsDataUri(att.sourceURL, signal);
        if (hydrated && hydrated.dataURI) {
          att.dataURI = hydrated.dataURI;
          att.mimeType = hydrated.mimeType || att.mimeType || 'image/png';
          const ext = att.mimeType.includes('jpeg') || att.mimeType.includes('jpg') ? 'jpg'
            : att.mimeType.includes('webp') ? 'webp'
            : att.mimeType.includes('avif') ? 'avif'
            : att.mimeType.includes('gif') ? 'gif' : 'png';
          if (att.filename && /\.png$/i.test(att.filename) && ext !== 'png') {
            att.filename = att.filename.replace(/\.png$/i, `.${ext}`);
          }
          att.availability = 'embedded';
        }
      }
    }));

    // Sequential region capture for sandboxed iframes / visual charts (needs viewport scroll)
    if (visualPending.length > 0 && !signal?.aborted) {
      const prevScrollX = typeof window !== 'undefined' ? (window.scrollX || 0) : 0;
      const prevScrollY = typeof window !== 'undefined' ? (window.scrollY || 0) : 0;
      const scroller = findScrollableAncestor(visualPending[0]?._captureEl);
      const prevScrollerTop = scroller ? scroller.scrollTop : null;
      for (const att of visualPending) {
        if (signal?.aborted) break;
        const el = att._captureEl;
        delete att._captureEl;
        if (!el || att.dataURI) continue;
        const regionUri = await captureElementRegionDataUri(el, signal);
        if (regionUri) {
          att.dataURI = regionUri;
          att.mimeType = 'image/png';
          att.availability = 'embedded';
        }
      }
      try {
        if (scroller && prevScrollerTop !== null) scroller.scrollTop = prevScrollerTop;
        if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
          window.scrollTo(prevScrollX, prevScrollY);
        }
      } catch (_) {}
    }

    // Strip any leftover non-serializable DOM references before messaging/storage
    for (const att of allAtts) {
      if (att && Object.prototype.hasOwnProperty.call(att, '_captureEl')) {
        delete att._captureEl;
      }
    }
    conv.attachments = allAtts;
    return conv;
  }

  function getPageStatus() {
    checkRouteChanged();
    const adapter = getAdapter();
    const url = window.location?.href || '';
    const info = adapter ? adapter.detectPlatform(url) : null;
    if (!info) return null;
    const extracted = info.platform === 'claude'
      ? adapter.extractClaudeDom(document, url)
      : adapter.extractGeminiDom(document, url);
    if (!pendingNavTransition && info.conversationId) {
      const sig = computeDomTurnSignature(extracted);
      if (sig) lastDomState = { url, platform: info.platform, convId: info.conversationId, signature: sig };
    }
    return {
      platform: info.platform,
      conversationId: info.conversationId,
      title: extracted.title,
      model: null,
      visibleTurnsCount: extracted.messages.length
    };
  }

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (sender?.id && sender.id !== chrome.runtime.id) return false;
      if (!message || !message.action) return false;
      const adapter = getAdapter();
      const url = window.location?.href || '';
      const info = adapter ? adapter.detectPlatform(url) : null;

      if (message.action === 'GET_PAGE_STATUS') {
        const status = getPageStatus();
        sendResponse({ success: Boolean(status), status });
        return false;
      }

      if (message.action === 'ACQUIRE_CONVERSATION') {
        checkRouteChanged();
        const startHref = window.location?.href || '';
        const infoAtStart = adapter ? adapter.detectPlatform(startHref) : null;
        if (!adapter || !infoAtStart) {
          sendResponse({ success: false, error: 'Plataforma no compatible' });
          return false;
        }
        if (message.conversationId && infoAtStart.conversationId !== message.conversationId) {
          sendResponse({
            success: false,
            error: `SOURCE_IDENTITY_MISMATCH: La conversación activa (${infoAtStart.conversationId || 'inicio'}) no coincide con la solicitada (${message.conversationId}).`
          });
          return false;
        }
        const startNavGen = navGeneration;
        const startConvId = infoAtStart.conversationId;
        if (activeAbortController) activeAbortController.abort();
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        activeAbortController = controller;
        (async () => {
          try {
            const extractNow = (curUrl, plat) => (plat === 'claude'
              ? adapter.extractClaudeDom(document, curUrl)
              : adapter.extractGeminiDom(document, curUrl));

            let data = extractNow(startHref, infoAtStart.platform);
            let turns = extractTurnEntries(data);
            let sig = turns.join('\n---\n');
            const domDeclMismatch = () => {
              const domCid = detectDomDeclaredConversationId();
              const normStart = normalizeDeclaredConvId(startConvId);
              return Boolean(domCid && normStart && domCid !== normStart);
            };
            const isStaleFromOtherConv = (ignoreUnhydratedRemote = false) => {
              if (domDeclMismatch()) return true;
              if (!ignoreUnhydratedRemote && lastDomState && startConvId && lastDomState.convId && lastDomState.convId !== startConvId) {
                if (lastDomState.signature && sig && sig === lastDomState.signature) return true;
              }
              if (matchesAnyForeignDom(startConvId, sig, turns, { ignoreUnhydratedRemote })) return true;
              return false;
            };
            const needsPostNavRenderWait = () => pendingNavTransition && !sig;

            if (isStaleFromOtherConv(false) || needsPostNavRenderWait()) {
              for (let waitStep = 0; waitStep < 12; waitStep++) {
                await new Promise(r => setTimeout(r, 100));
                if (controller?.signal?.aborted || checkRouteChanged() || navGeneration !== startNavGen || (window.location?.href || '') !== startHref) {
                  sendResponse({ success: false, error: 'NAVIGATION_ABORT: La conversación cambió durante la espera de convergencia DOM.' });
                  return;
                }
                data = extractNow(startHref, infoAtStart.platform);
                turns = extractTurnEntries(data);
                sig = turns.join('\n---\n');
                if (!isStaleFromOtherConv(false) && !needsPostNavRenderWait()) break;
              }
              if (isStaleFromOtherConv(true)) {
                sendResponse({
                  success: false,
                  error: 'SOURCE_IDENTITY_STALE_DOM: El DOM aún refleja una conversación anterior tras navegación SPA.'
                });
                return;
              }
            }

            if (controller?.signal?.aborted || checkRouteChanged() || navGeneration !== startNavGen || (window.location?.href || '') !== startHref) {
              sendResponse({ success: false, error: 'NAVIGATION_ABORT: La conversación cambió antes de hidratar recursos.' });
              return;
            }

            await hydrateConversationImages(data, controller?.signal);

            turns = extractTurnEntries(data);
            sig = turns.join('\n---\n');

            const afterHref = window.location?.href || '';
            const afterInfo = adapter.detectPlatform(afterHref);
            if (
              controller?.signal?.aborted ||
              checkRouteChanged() ||
              navGeneration !== startNavGen ||
              afterHref !== startHref ||
              !afterInfo ||
              afterInfo.platform !== infoAtStart.platform ||
              afterInfo.conversationId !== startConvId ||
              (message.conversationId && afterInfo.conversationId !== message.conversationId) ||
              domDeclMismatch()
            ) {
              sendResponse({ success: false, error: 'NAVIGATION_ABORT: La conversación cambió durante la captura.' });
              return;
            }

            if (isStaleFromOtherConv(false)) {
              sendResponse({
                success: false,
                error: 'SOURCE_IDENTITY_STALE_DOM: Los recursos hidratados aún pertenecen a una conversación anterior tras navegación SPA.'
              });
              return;
            }

            pendingNavTransition = false;
            if (startConvId && sig) {
              const snap = { url: startHref, platform: infoAtStart.platform, convId: startConvId, signature: sig, turns };
              lastDomState = snap;
              recordForeignDom(startConvId, snap);
            }
            sendResponse({ success: true, data });
          } catch (err) {
            sendResponse({ success: false, error: err.message });
          } finally {
            if (activeAbortController === controller) activeAbortController = null;
          }
        })();
        return true;
      }

      if (message.action === 'RESOLVE_CONVERSATION_ASSETS') {
        checkRouteChanged();
        const curInfo = adapter ? adapter.detectPlatform(window.location?.href || '') : null;
        if (!curInfo || (message.conversationId && curInfo.conversationId !== message.conversationId)) {
          sendResponse({ success: false, error: 'SOURCE_IDENTITY_MISMATCH: La conversación activa no coincide.' });
          return false;
        }
        (async () => {
          try {
            const conv = message.conversation ? JSON.parse(JSON.stringify(message.conversation)) : null;
            if (!conv) {
              sendResponse({ success: false, error: 'Conversación inválida' });
              return;
            }
            await hydrateConversationImages(conv, null);
            sendResponse({ success: true, data: conv });
          } catch (err) {
            sendResponse({ success: false, error: err.message || 'Error hidratando recursos' });
          }
        })();
        return true;
      }

      if (message.action === 'CANCEL_ACQUISITION') {
        if (activeAbortController) {
          activeAbortController.abort();
          activeAbortController = null;
        }
        sendResponse({ success: true });
        return false;
      }

      return false;
    });
  }
})();
