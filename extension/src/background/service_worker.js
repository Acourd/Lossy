importScripts('../core/storage/liner_db.js');
const clipDb = new LinerDB();
clipDb.open().catch(() => {});
let clipWriteQueue=Promise.resolve();
/**
 * AI Conversation Portability (AICP / Liner) — Background Service Worker (Manifest V3)
 * Mantiene la extensión activa bajo demanda, sin persistencia en memoria ni conexiones externas.
 */

chrome.runtime.onInstalled.addListener(() => {
  console.log('[Liner Service Worker] Extensión instalada con éxito. Modo 100% Local-First.');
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
    const doCapture = () => {
      try {
        chrome.tabs.captureVisibleTab(windowId, { format: 'png' }, (dataURI) => {
          const err = chrome.runtime?.lastError;
          if (err || !dataURI) {
            sendResponse({ success: false, error: err?.message || 'No se pudo capturar la pestaña visible' });
          } else {
            sendResponse({ success: true, dataURI });
          }
        });
      } catch (err) {
        sendResponse({ success: false, error: err.message || 'Error al capturar pestaña visible' });
      }
    };
    if (typeof chrome.tabs?.query === 'function') {
      chrome.tabs.query({ active: true, windowId }, (tabs) => {
        const qErr = chrome.runtime?.lastError;
        const liveActive = Array.isArray(tabs) ? tabs[0] : null;
        if (qErr || !liveActive || liveActive.id !== senderTab.id || !isAllowedCaptureUrl(liveActive.url)) {
          sendResponse({ success: false, error: 'La pestaña remitente ya no es la pestaña activa permitida' });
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
    if (parsed.protocol !== 'https:') { sendResponse({ success: false, error: 'Solo se permiten URLs HTTPS' }); return false; }
    const host = parsed.hostname.toLowerCase();
    const allowedHost = /(?:^|\.)(?:googleusercontent\.com|gstatic\.com|google\.com|claude\.ai|anthropic\.com|oaiusercontent\.com|chatgpt\.com|openai\.com)$/.test(host);
    if (!allowedHost) { sendResponse({ success: false, error: 'Dominio de imagen no permitido' }); return false; }
    (async () => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;
      try {
        const res = await fetch(rawUrl, { credentials: 'include', signal: controller?.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentLen = Number(res.headers?.get('content-length') || 0);
        if (contentLen > 15 * 1024 * 1024) throw new Error('Imagen demasiado grande');
        const buf = await res.arrayBuffer();
        if (!buf || !buf.byteLength || buf.byteLength > 15 * 1024 * 1024) throw new Error('Tamaño de imagen inválido');
        const mimeType = String(res.headers?.get('content-type') || 'image/png').split(';')[0].trim().toLowerCase();
        if (!/^image\/(?:png|jpe?g|gif|webp|avif)$/i.test(mimeType)) throw new Error('Tipo de imagen no permitido');
        const bytes = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        sendResponse({ success: true, dataURI: `data:${mimeType};base64,${btoa(bin)}`, mimeType });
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
