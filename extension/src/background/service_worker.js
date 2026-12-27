importScripts('../core/storage/liner_db.js');
const clipDb = new LinerDB();
clipDb.open().catch(() => {});
let clipWriteQueue=Promise.resolve();
/**
 * AI Conversation Portability (AICP / Liner) — Background Service Worker (Manifest V3)
 * Mantiene la extensión activa bajo demanda, sin persistencia en memoria ni conexiones externas.
 */

chrome.runtime.onInstalled.addListener(() => {
  console.log('[Lossy Service Worker] Extensión instalada con éxito. Modo 100% Local-First.');
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (chrome.runtime?.id && (!sender || sender.id !== chrome.runtime.id)) return false;
  if (!request || typeof request !== 'object') return false;
  if(request.action==='SAVE_CLIP'){
    if(typeof request.clip?.canonicalId !== 'string' || !request.clip.canonicalId.startsWith('clip_')){sendResponse({success:false,error:'Clip inválido'});return false;}
    const enqueuedWipeEpoch = clipDb.getWipeEpoch();
    const expectedIdbWipeEpoch = clipDb._resolveBaselineIdbEpoch();
    const write = () => clipDb.saveClip(request.clip, { expectedWipeEpoch: enqueuedWipeEpoch, expectedIdbWipeEpoch });
    const job=clipWriteQueue.then(write,write);clipWriteQueue=job;
    job.then(id=>sendResponse({success:true,id})).catch(error=>sendResponse({success:false,error:error.message}));
    return true;
  }
  if (request.action === 'OPEN_WORKSPACE') {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/workspace/workspace.html') });
    sendResponse({ success: true });
    return false;
  }
  if (request.action === 'CAPTURE_VISIBLE_TAB') {
    const senderTab = sender?.tab;
    const windowId = senderTab?.windowId;
    if (!senderTab || typeof senderTab.id !== 'number' || typeof windowId !== 'number' || senderTab.active !== true) {
      sendResponse({ success: false, error: 'Solo se permite capturar desde la pestaña activa' });
      return false;
    }
    if (typeof chrome.tabs?.captureVisibleTab !== 'function') {
      sendResponse({ success: false, error: 'captureVisibleTab no disponible' });
      return false;
    }
    const isAllowedCaptureUrl = (u) => {
      try {
        const parsed = new URL(String(u || ''));
        if (parsed.protocol !== 'https:') return false;
        const h = parsed.hostname.toLowerCase();
        return h === 'gemini.google.com' || h === 'claude.ai';
      } catch (_) {
        return false;
      }
    };
    if (!isAllowedCaptureUrl(senderTab.url)) {
      sendResponse({ success: false, error: 'Origen de pestaña no permitido para captura visual' });
      return false;
    }
    const expectedUrl = (typeof request.expectedUrl === 'string' && request.expectedUrl.trim())
      ? request.expectedUrl.trim()
      : senderTab.url;
    if (expectedUrl !== senderTab.url || !isAllowedCaptureUrl(expectedUrl)) {
      sendResponse({ success: false, error: 'La URL esperada no coincide con la pestaña activa permitida' });
      return false;
    }
    const doCapture = () => {
      try {
        chrome.tabs.captureVisibleTab(windowId, { format: 'png' }, (dataURI) => {
          const err = chrome.runtime?.lastError;
          if (err || !dataURI) {
            sendResponse({ success: false, error: err?.message || 'No se pudo capturar la pestaña visible' });
            return;
          }
          if (typeof chrome.tabs?.query === 'function') {
            chrome.tabs.query({ active: true, windowId }, (postTabs) => {
              const postErr = chrome.runtime?.lastError;
              const postActive = Array.isArray(postTabs) ? postTabs[0] : null;
              if (postErr || !postActive || postActive.id !== senderTab.id || postActive.url !== expectedUrl || !isAllowedCaptureUrl(postActive.url)) {
                sendResponse({ success: false, error: 'La pestaña activa o su URL cambió durante la captura visual' });
                return;
              }
              sendResponse({ success: true, dataURI, capturedUrl: expectedUrl, tabId: senderTab.id });
            });
            return;
          }
          sendResponse({ success: true, dataURI, capturedUrl: expectedUrl, tabId: senderTab.id });
        });
      } catch (err) {
        sendResponse({ success: false, error: err.message || 'Error al capturar pestaña visible' });
      }
    };
    if (typeof chrome.tabs?.query === 'function') {
      chrome.tabs.query({ active: true, windowId }, (tabs) => {
        const qErr = chrome.runtime?.lastError;
        const liveActive = Array.isArray(tabs) ? tabs[0] : null;
        if (qErr || !liveActive || liveActive.id !== senderTab.id || liveActive.url !== expectedUrl || !isAllowedCaptureUrl(liveActive.url)) {
          sendResponse({ success: false, error: 'La pestaña remitente ya no coincide con la pestaña o URL activa permitida' });
          return;
        }
        doCapture();
      });
      return true;
    }
    doCapture();
    return true;
  }
  if (request.action === 'FETCH_IMAGE_DATA_URI') {
    const rawUrl = typeof request.url === 'string' ? request.url.trim() : '';
    let parsed;
    try { parsed = new URL(rawUrl); } catch (_) { sendResponse({ success: false, error: 'URL inválida' }); return false; }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) { sendResponse({ success: false, error: 'Solo se permiten URLs HTTPS válidas' }); return false; }
    const host = parsed.hostname.toLowerCase();
    const allowedHost = /(?:^|\.)(?:googleusercontent\.com|gstatic\.com|gemini\.google\.com|lh3\.google\.com|claude\.ai|anthropic\.com|oaiusercontent\.com|chatgpt\.com|openai\.com)$/.test(host);
    if (!allowedHost) { sendResponse({ success: false, error: 'Dominio de imagen no permitido' }); return false; }
    (async () => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;
      try {
        const res = await fetch(rawUrl, { credentials: 'include', redirect: 'error', signal: controller?.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentLen = Number(res.headers?.get('content-length') || 0);
        if (contentLen > 15 * 1024 * 1024) throw new Error('Imagen demasiado grande');
        const buf = await res.arrayBuffer();
        if (!buf || !buf.byteLength || buf.byteLength > 15 * 1024 * 1024) throw new Error('Tamaño de imagen inválido');
        const mimeType = String(res.headers?.get('content-type') || 'image/png').split(';')[0].trim().toLowerCase();
        if (!/^image\/(?:png|jpe?g|gif|webp|avif)$/i.test(mimeType)) throw new Error('Tipo de imagen no permitido');
        const bytes = new Uint8Array(buf);
        const detectMagicImageMime = (b) => {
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
        };
        const detectedMime = detectMagicImageMime(bytes);
        if (!detectedMime) throw new Error('Firma binaria de imagen no válida');
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        sendResponse({ success: true, dataURI: `data:${detectedMime};base64,${btoa(bin)}`, mimeType: detectedMime });
      } catch (err) {
        sendResponse({ success: false, error: err.message || 'Error al descargar imagen' });
      } finally {
        if (timer) clearTimeout(timer);
      }
    })();
    return true;
  }
  return false;
});
