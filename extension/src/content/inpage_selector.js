/**
 * Lossy — Direct In-Page Message Selection (ChatGPT & Gemini)
 * Zero-emoji, strict-CSP (no inline handlers), Shadow-DOM floating Crystal dock,
 * Shift+Click range selection, "Solo IA" filter, Clean Copy, and Markdown Export.
 * Every injected element carries data-lossy-ui="true" so extractors ignore it.
 */
(function initLossyInPageSelector(globalScope) {
  'use strict';

  const UI_ATTR = 'data-lossy-ui';
  const DOCK_HOST_ID = 'lossy-inpage-dock-host';
  const STYLE_ID = 'lossy-inpage-selector-style';
  const CHECK_CLASS = 'lossy-inpage-check-btn';
  const SELECTED_CLASS = 'lossy-inpage-turn-selected';
  const TURN_HOST_CLASS = 'lossy-inpage-turn-host';
  const UI_LANG_KEY = 'lossy.uiLanguage';

  // English fallback map used only if LossyI18n is not present (e.g. standalone unit tests)
  const FALLBACK_EN = {
    'Seleccionar': 'Select',
    'Seleccionado': 'Selected',
    'Todos': 'All',
    'Solo IA': 'AI only',
    'Limpiar': 'Clear',
    'Copiar limpio': 'Copy clean',
    'Exportar MD': 'Export MD',
    'Cerrar': 'Close',
    'Sin mensajes vigentes seleccionados': 'No active messages selected',
    'No se pudo copiar al portapapeles': 'Could not copy to clipboard',
    'Error al exportar Markdown': 'Failed to export Markdown',
    'Selección de mensajes Lossy': 'Lossy message selection',
    'Conversación seleccionada': 'Selected conversation',
    'Usuario': 'User',
    'IA': 'AI'
  };

  let activeLanguage = 'en';

  function syncLanguageFromI18n() {
    const i18n = globalScope.LossyI18n;
    if (i18n && typeof i18n.getLanguage === 'function') {
      activeLanguage = i18n.getLanguage() === 'es' ? 'es' : 'en';
    }
    return activeLanguage;
  }

  function setLanguage(lang) {
    activeLanguage = lang === 'es' ? 'es' : 'en';
    const i18n = globalScope.LossyI18n;
    if (i18n && typeof i18n.setLanguage === 'function') {
      i18n.setLanguage(activeLanguage);
    }
    return activeLanguage;
  }

  function tr(esText) {
    const lang = syncLanguageFromI18n();
    if (lang === 'es') return esText;
    const i18n = globalScope.LossyI18n;
    if (i18n && typeof i18n.translateText === 'function') {
      const translated = i18n.translateText(esText);
      if (translated !== esText) return translated;
    }
    if (Object.prototype.hasOwnProperty.call(FALLBACK_EN, esText)) {
      return FALLBACK_EN[esText];
    }
    return esText
      .replace(/^(\d+) de (\d+) mensajes$/, '$1 of $2 messages')
      .replace(/^Copiados (\d+) mensajes$/, 'Copied $1 messages')
      .replace(/^Exportados (\d+) mensajes \(\.md\)$/, 'Exported $1 messages (.md)')
      .replace(/^Seleccionar mensaje (\d+)$/, 'Select message $1');
  }

  // Hydrate persisted UI language once (default: English; Spanish only when explicitly chosen)
  if (typeof globalScope.chrome !== 'undefined' && globalScope.chrome.storage && globalScope.chrome.storage.local) {
    try {
      const maybePromise = globalScope.chrome.storage.local.get(UI_LANG_KEY, (stored) => {
        if (stored && typeof stored === 'object' && Object.prototype.hasOwnProperty.call(stored, UI_LANG_KEY)) {
          setLanguage(stored[UI_LANG_KEY] === 'es' ? 'es' : 'en');
          if (typeof refreshDockLocale === 'function') refreshDockLocale();
        }
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then((stored) => {
          if (stored && typeof stored === 'object' && Object.prototype.hasOwnProperty.call(stored, UI_LANG_KEY)) {
            setLanguage(stored[UI_LANG_KEY] === 'es' ? 'es' : 'en');
            if (typeof refreshDockLocale === 'function') refreshDockLocale();
          }
        }).catch(() => {});
      }
    } catch (_) { /* ignore missing extension storage */ }
  }

  function detectPlatform(url) {
    const u = String(url || '').toLowerCase();
    if (u.includes('chatgpt.com') || u.includes('chat.openai.com')) return 'chatgpt';
    if (u.includes('gemini.google.com')) return 'gemini';
    if (u.includes('claude.ai')) return 'claude';
    return 'unknown';
  }

  function findTurnElements(doc, platform) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return [];
    const plat = platform || detectPlatform(doc.location && doc.location.href);
    let nodes = [];

    if (plat === 'chatgpt') {
      nodes = Array.from(doc.querySelectorAll(
        '[data-testid^="conversation-turn-"], [data-message-author-role], [data-turn-id], [data-message-id]'
      ));
    } else if (plat === 'gemini') {
      const primary = Array.from(doc.querySelectorAll('user-query, model-response'));
      if (primary.length > 0) {
        nodes = primary;
      } else {
        nodes = Array.from(doc.querySelectorAll('.query-text, .model-response-text'));
      }
    } else if (plat === 'claude') {
      nodes = Array.from(doc.querySelectorAll('[data-testid="user-message"], .font-claude-message, .font-claude-response'));
    }

    // Filter out Lossy UI, drop multi-turn wrappers (including nested wrappers) while keeping
    // explicit conversation-turn articles/sections atomic even when they contain multiple fragments.
    const valid = nodes.filter((el) => el && !(el.getAttribute && el.getAttribute(UI_ATTR) === 'true'));
    const isExplicitChatGptTurn = (el) => {
      if (plat !== 'chatgpt' || !el || typeof el.getAttribute !== 'function') return false;
      const tag = (el.tagName || '').toLowerCase();
      const tid = el.getAttribute('data-testid') || '';
      return (tag === 'article' || tag === 'section') && tid.startsWith('conversation-turn-');
    };
    const singleTurnCandidates = valid.filter((el) => {
      if (isExplicitChatGptTurn(el)) return true;
      const descendants = valid.filter((other) => other !== el && typeof el.contains === 'function' && el.contains(other));
      if (descendants.length === 0) return true;
      if (plat === 'chatgpt') {
        if (descendants.some(isExplicitChatGptTurn)) return false;
        const roles = new Set(descendants.map((d) => inferTurnRole(d, plat)).filter((r) => r !== 'unknown'));
        if (roles.size >= 2) return false;
      }
      return true;
    });
    return singleTurnCandidates.filter((el) => !singleTurnCandidates.some((other) => other !== el && typeof other.contains === 'function' && other.contains(el)));
  }

  function inferTurnRole(el, platform) {
    if (!el) return 'unknown';
    const tag = (el.tagName || '').toLowerCase();
    const cls = typeof el.className === 'string' ? el.className : '';
    const roleAttr = el.getAttribute && el.getAttribute('data-message-author-role');
    if (roleAttr === 'user') return 'user';
    if (roleAttr === 'assistant') return 'assistant';
    if (roleAttr === 'system' || roleAttr === 'tool') return roleAttr;

    if (platform === 'chatgpt') {
      if (el.querySelector && el.querySelector('[data-message-author-role="user"]')) return 'user';
      if (el.querySelector && el.querySelector('[data-message-author-role="assistant"]')) return 'assistant';
      const turnAttr = el.getAttribute && el.getAttribute('data-turn');
      if (turnAttr === 'user') return 'user';
      if (turnAttr === 'assistant') return 'assistant';
      return 'unknown';
    }
    if (platform === 'gemini') {
      if (tag === 'user-query' || /\bquery-text\b/.test(cls)) return 'user';
      if (tag === 'model-response' || /\bmodel-response-text\b/.test(cls)) return 'assistant';
      return 'unknown';
    }
    if (platform === 'claude') {
      const tid = el.getAttribute && el.getAttribute('data-testid');
      if (tid === 'user-message') return 'user';
      if (/\bfont-claude-(?:message|response)\b/.test(cls)) return 'assistant';
      return 'unknown';
    }
    return 'unknown';
  }

  function resolveDomMarkdownSerializer() {
    const mp = (globalScope.Lossy && globalScope.Lossy.MultiPlatform) || globalScope.LossyMultiPlatform;
    if (mp && typeof mp.serializeDomToMarkdown === 'function') return mp.serializeDomToMarkdown;
    return null;
  }

  function extractCleanTurnText(el, platform) {
    if (!el) return '';
    const clone = el.cloneNode(true);
    if (clone.querySelectorAll) {
      clone.querySelectorAll(`[${UI_ATTR}="true"], .sr-only, script, style, button, .thoughts-container, .model-thoughts, model-thoughts`).forEach((n) => n.remove());
    }

    const serializer = resolveDomMarkdownSerializer();
    if (serializer) {
      const md = String(serializer(clone) || '').trim();
      if (md) return md;
    }

    const raw = (clone.innerText || clone.textContent || '').replace(/\r\n/g, '\n');
    return raw.trim();
  }

  function buildSelectedMarkdown(turns, meta = {}) {
    const title = String(meta.title || tr('Conversación seleccionada')).trim();
    const platform = String(meta.platform || 'ai');
    const url = String(meta.url || '');
    const platformLabel = platform === 'chatgpt' ? 'ChatGPT' : platform === 'gemini' ? 'Gemini' : platform === 'claude' ? 'Claude' : tr('IA');
    const exportedAt = meta.exportedAt || new Date().toISOString();

    const frontmatter = [
      '---',
      `title: ${JSON.stringify(title)}`,
      `platform: ${JSON.stringify(platform)}`,
      `selected_turns: ${turns.length}`,
      `exported_at: ${JSON.stringify(exportedAt)}`,
      url ? `source: ${JSON.stringify(url)}` : null,
      'schema: "Lossy Selective Export v1"',
      '---',
      ''
    ].filter((line) => line !== null).join('\n');

    const body = turns.map((t, idx) => {
      const author = t.role === 'user' ? tr('Usuario') : platformLabel;
      return `### ${idx + 1}. ${author}\n\n${t.text}`;
    }).join('\n\n---\n\n');

    return `${frontmatter}# ${title}\n\n${body}\n`;
  }

  function makeSafeFilename(title, ext) {
    const base = String(title || 'seleccion')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48)
      .toLowerCase();
    return `${base || 'seleccion'}_lossy.${ext}`;
  }

  function createController(doc = globalScope.document, win = globalScope.window) {
    const state = {
      active: false,
      platform: 'unknown',
      pathname: '',
      turns: [], // [{ index, el, role, btn }]
      selected: new Set(),
      lastClickedIndex: null,
      dockHost: null,
      dockShadow: null,
      statusTimer: null,
      keyHandler: null,
      storageHandler: null,
      navCheckTimer: null
    };

    function ensureTurnStyles() {
      if (!doc || !doc.head || doc.getElementById(STYLE_ID)) return;
      const style = doc.createElement('style');
      style.id = STYLE_ID;
      style.setAttribute(UI_ATTR, 'true');
      style.textContent = `
        .${TURN_HOST_CLASS} {
          position: relative !important;
          padding-bottom: 44px !important;
          transition: outline-color 160ms ease, background-color 160ms ease !important;
          border-radius: 14px !important;
        }
        .${SELECTED_CLASS} {
          outline: 1.5px solid rgba(255, 255, 255, 0.55) !important;
          outline-offset: 4px !important;
          background-color: rgba(255, 255, 255, 0.045) !important;
        }
        .${CHECK_CLASS} {
          position: absolute !important;
          bottom: 8px !important;
          right: 12px !important;
          z-index: 40 !important;
          display: inline-flex !important;
          align-items: center !important;
          gap: 6px !important;
          height: 28px !important;
          padding: 0 10px 0 7px !important;
          border-radius: 999px !important;
          border: 1px solid rgba(255, 255, 255, 0.24) !important;
          background: rgba(12, 13, 16, 0.86) !important;
          color: #f4f5f7 !important;
          font: 600 11px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif !important;
          cursor: pointer !important;
          backdrop-filter: blur(14px) !important;
          -webkit-backdrop-filter: blur(14px) !important;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45) !important;
          transition: transform 130ms ease, background 150ms ease, border-color 150ms ease !important;
        }
        .${CHECK_CLASS}:hover {
          border-color: rgba(255, 255, 255, 0.58) !important;
          transform: translateY(-1px) !important;
        }
        .${CHECK_CLASS}[aria-pressed="true"] {
          background: linear-gradient(180deg, #ffffff 0%, #dfe1e6 100%) !important;
          color: #0a0a0c !important;
          border-color: #ffffff !important;
        }
        .${CHECK_CLASS} .lossy-check-box {
          width: 14px !important;
          height: 14px !important;
          border-radius: 4px !important;
          border: 1.5px solid currentColor !important;
          display: inline-grid !important;
          place-items: center !important;
        }
      `;
      doc.head.appendChild(style);
    }

    function updateTurnVisuals() {
      for (const item of state.turns) {
        const isSel = state.selected.has(item.index);
        if (item.el && item.el.classList) {
          item.el.classList.toggle(SELECTED_CLASS, isSel);
        }
        if (item.btn) {
          item.btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');
          item.btn.setAttribute('aria-label', tr(`Seleccionar mensaje ${item.index + 1}`));
          const lbl = item.btn.querySelector('.lossy-check-label');
          if (lbl) lbl.textContent = isSel ? tr('Seleccionado') : tr('Seleccionar');
          const mark = item.btn.querySelector('.lossy-check-mark');
          if (mark) mark.style.opacity = isSel ? '1' : '0';
        }
      }
      updateDockSummary();
    }

    function updateDockSummary(notice = null) {
      if (!state.dockShadow) return;
      const countEl = state.dockShadow.getElementById('lossy-dock-count');
      const copyBtn = state.dockShadow.getElementById('lossy-dock-copy');
      const exportBtn = state.dockShadow.getElementById('lossy-dock-export');
      const total = state.turns.length;
      const sel = state.selected.size;
      if (countEl) {
        countEl.textContent = notice || tr(`${sel} de ${total} mensajes`);
      }
      if (copyBtn) copyBtn.disabled = sel === 0;
      if (exportBtn) exportBtn.disabled = sel === 0;
    }

    function flashDockNotice(msg) {
      updateDockSummary(msg);
      if (state.statusTimer) clearTimeout(state.statusTimer);
      state.statusTimer = setTimeout(() => updateDockSummary(), 2200);
    }

    function toggleIndex(idx, shiftKey) {
      if (shiftKey && state.lastClickedIndex !== null && state.lastClickedIndex !== idx) {
        const start = Math.min(state.lastClickedIndex, idx);
        const end = Math.max(state.lastClickedIndex, idx);
        const shouldSelect = !state.selected.has(idx);
        for (let i = start; i <= end; i++) {
          if (shouldSelect) state.selected.add(i);
          else state.selected.delete(i);
        }
      } else {
        if (state.selected.has(idx)) state.selected.delete(idx);
        else state.selected.add(idx);
      }
      state.lastClickedIndex = idx;
      updateTurnVisuals();
    }

    function selectAll() {
      state.turns.forEach((t) => state.selected.add(t.index));
      updateTurnVisuals();
    }

    function selectAssistantOnly() {
      state.selected.clear();
      state.turns.filter((t) => t.role === 'assistant').forEach((t) => state.selected.add(t.index));
      updateTurnVisuals();
    }

    function clearSelection() {
      state.selected.clear();
      state.lastClickedIndex = null;
      updateTurnVisuals();
    }

    function getTurnIdentityKey(el) {
      if (!el || typeof el.getAttribute !== 'function') return '';
      return String(el.getAttribute('data-message-id') || el.getAttribute('data-testid') || el.id || '');
    }

    function isTurnNodeLive(item) {
      const el = item && item.el;
      if (!el) return false;
      if (el.isConnected === false) return false;
      if (doc && doc.body && typeof doc.body.contains === 'function' && !doc.body.contains(el)) return false;
      if (inferTurnRole(el, state.platform) !== item.role) return false;
      if (getTurnIdentityKey(el) !== item.identityKey) return false;
      const currentText = extractCleanTurnText(el, state.platform);
      if (!item.snapshotText || !currentText) return false;
      if (currentText === item.snapshotText) return true;
      // Allow legitimate in-place streaming growth only for assistant turns (strict monotonic prefix)
      if (item.role === 'assistant' && currentText.length > item.snapshotText.length) {
        if (currentText.startsWith(item.snapshotText)) {
          item.snapshotText = currentText;
          return true;
        }
        // Handle fenced code-block streaming where the closing fence moves downward as lines arrive
        const stripTrailingFence = (s) => String(s || '').replace(/\n(`{3,}|~{3,})[ \t]*$/, '');
        const prevOpen = stripTrailingFence(item.snapshotText);
        if (prevOpen !== item.snapshotText && prevOpen.length > 0 && currentText.startsWith(prevOpen)) {
          item.snapshotText = currentText;
          return true;
        }
      }
      return false;
    }

    function isContextStillValid() {
      if (!state.active) return false;
      const nowPath = (win && win.location && win.location.pathname) || '';
      if (nowPath !== state.pathname) {
        stop();
        return false;
      }
      return true;
    }

    function collectSelectedTurns() {
      if (!isContextStillValid()) return [];
      const liveTurns = state.turns.filter((t) => state.selected.has(t.index) && isTurnNodeLive(t));
      if (liveTurns.length !== state.selected.size) {
        // Drop detached/recycled nodes so stale DOM is never exported
        state.selected = new Set(liveTurns.map((t) => t.index));
        updateTurnVisuals();
      }
      return liveTurns
        .map((t) => ({
          index: t.index,
          role: t.role,
          text: extractCleanTurnText(t.el, state.platform)
        }))
        .filter((t) => t.text.length > 0);
    }

    async function copySelected() {
      if (!isContextStillValid()) return false;
      const turns = collectSelectedTurns();
      if (turns.length === 0) {
        flashDockNotice(tr('Sin mensajes vigentes seleccionados'));
        return false;
      }
      const md = buildSelectedMarkdown(turns, {
        title: (doc && doc.title) || tr('Conversación seleccionada'),
        platform: state.platform,
        url: win && win.location ? win.location.href : ''
      });
      try {
        if (win && win.navigator && win.navigator.clipboard && win.navigator.clipboard.writeText) {
          await win.navigator.clipboard.writeText(md);
        } else {
          const ta = doc.createElement('textarea');
          ta.setAttribute(UI_ATTR, 'true');
          ta.value = md;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          doc.body.appendChild(ta);
          let execOk = false;
          try {
            if (typeof ta.select === 'function') ta.select();
            execOk = Boolean(doc && typeof doc.execCommand === 'function' && doc.execCommand('copy'));
          } finally {
            ta.remove();
          }
          if (!execOk) {
            flashDockNotice(tr('No se pudo copiar al portapapeles'));
            return false;
          }
        }
        flashDockNotice(tr(`Copiados ${turns.length} mensajes`));
        return true;
      } catch (_) {
        flashDockNotice(tr('No se pudo copiar al portapapeles'));
        return false;
      }
    }

    function exportSelectedMarkdown() {
      if (!isContextStillValid()) return false;
      const turns = collectSelectedTurns();
      if (turns.length === 0) {
        flashDockNotice(tr('Sin mensajes vigentes seleccionados'));
        return false;
      }
      const title = (doc && doc.title) || tr('Conversación seleccionada');
      const md = buildSelectedMarkdown(turns, {
        title,
        platform: state.platform,
        url: win && win.location ? win.location.href : ''
      });
      try {
        const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.setAttribute(UI_ATTR, 'true');
        a.href = url;
        a.download = makeSafeFilename(title, 'md');
        doc.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        flashDockNotice(tr(`Exportados ${turns.length} mensajes (.md)`));
        return true;
      } catch (_) {
        flashDockNotice(tr('Error al exportar Markdown'));
        return false;
      }
    }

    function mountDock() {
      if (!doc || !doc.body) return;
      const existing = doc.getElementById(DOCK_HOST_ID);
      if (existing) existing.remove();

      const host = doc.createElement('div');
      host.id = DOCK_HOST_ID;
      host.setAttribute(UI_ATTR, 'true');
      host.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:2147483640;max-width:calc(100vw - 24px);';
      const shadow = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;

      const style = doc.createElement('style');
      style.textContent = `
        :host { all: initial; }
        .dock {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          padding: 9px 12px;
          border-radius: 999px;
          background: linear-gradient(155deg, rgba(255,255,255,0.10), rgba(255,255,255,0.03)), rgba(10, 11, 14, 0.88);
          border: 1px solid rgba(255, 255, 255, 0.16);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 18px 48px rgba(0, 0, 0, 0.68);
          backdrop-filter: blur(24px) saturate(175%);
          -webkit-backdrop-filter: blur(24px) saturate(175%);
          color: #f4f5f7;
          font: 500 12px/1 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif;
        }
        .count {
          padding: 0 8px 0 6px;
          font-weight: 650;
          color: #ffffff;
          white-space: nowrap;
        }
        .sep { width: 1px; height: 18px; background: rgba(255, 255, 255, 0.12); }
        button {
          height: 30px;
          padding: 0 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.06);
          color: #e9eaee;
          font: 600 11.5px/1 inherit;
          cursor: pointer;
          transition: background 140ms ease, border-color 140ms ease, transform 120ms ease;
          white-space: nowrap;
        }
        button:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.15);
          border-color: rgba(255, 255, 255, 0.30);
        }
        button:disabled { opacity: 0.4; cursor: not-allowed; }
        button.primary {
          background: linear-gradient(180deg, #ffffff 0%, #dfe1e6 100%);
          color: #0a0a0c;
          border-color: #ffffff;
        }
        button.primary:hover:not(:disabled) { filter: brightness(1.04); }
        button.ghost { background: transparent; border-color: transparent; color: #a7abb5; }
        button.ghost:hover { color: #ffffff; background: rgba(255, 255, 255, 0.08); }
      `;

      const dock = doc.createElement('div');
      dock.className = 'dock';
      dock.setAttribute('role', 'region');
      dock.setAttribute('aria-label', tr('Selección de mensajes Lossy'));

      const count = doc.createElement('span');
      count.id = 'lossy-dock-count';
      count.className = 'count';
      dock.appendChild(count);

      const mkBtn = (id, text, cls, handler) => {
        const b = doc.createElement('button');
        b.type = 'button';
        if (id) b.id = id;
        if (cls) b.className = cls;
        b.textContent = text;
        b.addEventListener('click', handler);
        return b;
      };

      const mkSep = () => {
        const s = doc.createElement('span');
        s.className = 'sep';
        s.setAttribute('aria-hidden', 'true');
        return s;
      };

      dock.appendChild(mkSep());
      dock.appendChild(mkBtn('lossy-dock-all', tr('Todos'), '', selectAll));
      dock.appendChild(mkBtn('lossy-dock-ai', tr('Solo IA'), '', selectAssistantOnly));
      dock.appendChild(mkBtn('lossy-dock-clear', tr('Limpiar'), 'ghost', clearSelection));
      dock.appendChild(mkSep());
      dock.appendChild(mkBtn('lossy-dock-copy', tr('Copiar limpio'), '', () => { copySelected(); }));
      dock.appendChild(mkBtn('lossy-dock-export', tr('Exportar MD'), 'primary', () => { exportSelectedMarkdown(); }));
      dock.appendChild(mkBtn('lossy-dock-close', tr('Cerrar'), 'ghost', stop));

      shadow.appendChild(style);
      shadow.appendChild(dock);
      doc.body.appendChild(host);
      state.dockHost = host;
      state.dockShadow = shadow;
      updateDockSummary();
    }

    function createCheckButton(idx) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = CHECK_CLASS;
      btn.setAttribute(UI_ATTR, 'true');
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', tr(`Seleccionar mensaje ${idx + 1}`));

      const box = doc.createElement('span');
      box.className = 'lossy-check-box';
      box.setAttribute('aria-hidden', 'true');

      const mark = doc.createElement('span');
      mark.className = 'lossy-check-mark';
      mark.textContent = '✓';
      mark.style.cssText = 'font-size:10px;line-height:1;opacity:0;transition:opacity 120ms ease;';
      box.appendChild(mark);

      const label = doc.createElement('span');
      label.className = 'lossy-check-label';
      label.textContent = tr('Seleccionar');

      btn.appendChild(box);
      btn.appendChild(label);
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        toggleIndex(idx, Boolean(ev.shiftKey));
      });
      return btn;
    }

    function start() {
      if (state.active) stop();
      state.platform = detectPlatform(win && win.location ? win.location.href : '');
      state.pathname = (win && win.location && win.location.pathname) || '';
      const turnEls = findTurnElements(doc, state.platform);
      if (turnEls.length === 0) {
        return { active: false, turnCount: 0, error: 'NO_TURNS_VISIBLE' };
      }

      ensureTurnStyles();
      state.active = true;
      state.selected.clear();
      state.lastClickedIndex = null;
      state.turns = turnEls.map((el, idx) => {
        const role = inferTurnRole(el, state.platform);
        const identityKey = getTurnIdentityKey(el);
        const snapshotText = extractCleanTurnText(el, state.platform);
        const btn = createCheckButton(idx);
        if (el.classList) el.classList.add(TURN_HOST_CLASS);
        el.appendChild(btn);
        return { index: idx, el, role, identityKey, snapshotText, btn };
      });

      mountDock();
      updateTurnVisuals();

      if (doc && typeof doc.addEventListener === 'function') {
        state.keyHandler = (ev) => {
          if (ev.key === 'Escape') stop();
        };
        doc.addEventListener('keydown', state.keyHandler);
      }
      if (win && typeof win.setInterval === 'function') {
        state.navCheckTimer = win.setInterval(() => {
          if (!state.active) return;
          const nowPath = (win.location && win.location.pathname) || '';
          if (nowPath !== state.pathname) stop();
        }, 700);
      }

      if (globalScope.chrome && globalScope.chrome.storage && globalScope.chrome.storage.onChanged && typeof globalScope.chrome.storage.onChanged.addListener === 'function') {
        state.storageHandler = (changes, areaName) => {
          if (areaName !== 'local' || !changes || !changes[UI_LANG_KEY]) return;
          setLanguage(changes[UI_LANG_KEY].newValue === 'es' ? 'es' : 'en');
          refreshDockLocale();
        };
        globalScope.chrome.storage.onChanged.addListener(state.storageHandler);
      }
      return { active: true, turnCount: state.turns.length, platform: state.platform };
    }

    function stop() {
      if (state.statusTimer) {
        clearTimeout(state.statusTimer);
        state.statusTimer = null;
      }
      if (state.navCheckTimer && win && typeof win.clearInterval === 'function') {
        win.clearInterval(state.navCheckTimer);
        state.navCheckTimer = null;
      }
      if (state.keyHandler && doc && typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('keydown', state.keyHandler);
        state.keyHandler = null;
      }
      if (state.storageHandler && globalScope.chrome && globalScope.chrome.storage && globalScope.chrome.storage.onChanged && typeof globalScope.chrome.storage.onChanged.removeListener === 'function') {
        globalScope.chrome.storage.onChanged.removeListener(state.storageHandler);
        state.storageHandler = null;
      }
      for (const item of state.turns) {
        if (item.btn && item.btn.remove) item.btn.remove();
        if (item.el && item.el.classList) {
          item.el.classList.remove(SELECTED_CLASS);
          item.el.classList.remove(TURN_HOST_CLASS);
        }
      }
      if (state.dockHost && state.dockHost.remove) {
        state.dockHost.remove();
      }
      const styleEl = doc && typeof doc.getElementById === 'function' ? doc.getElementById(STYLE_ID) : null;
      if (styleEl && styleEl.remove) {
        styleEl.remove();
      }
      state.turns = [];
      state.selected.clear();
      state.lastClickedIndex = null;
      state.dockHost = null;
      state.dockShadow = null;
      state.active = false;
      return { active: false };
    }

    function toggle() {
      return state.active ? stop() : start();
    }

    function refreshDockLocale() {
      if (!state.active) return;
      if (state.dockShadow) {
        const dock = state.dockShadow.querySelector ? state.dockShadow.querySelector('.dock') : null;
        if (dock && typeof dock.setAttribute === 'function') dock.setAttribute('aria-label', tr('Selección de mensajes Lossy'));
        const map = {
          'lossy-dock-all': 'Todos',
          'lossy-dock-ai': 'Solo IA',
          'lossy-dock-clear': 'Limpiar',
          'lossy-dock-copy': 'Copiar limpio',
          'lossy-dock-export': 'Exportar MD',
          'lossy-dock-close': 'Cerrar'
        };
        for (const [id, esText] of Object.entries(map)) {
          const el = state.dockShadow.getElementById ? state.dockShadow.getElementById(id) : null;
          if (el) el.textContent = tr(esText);
        }
      }
      updateTurnVisuals();
    }

    return {
      start,
      stop,
      toggle,
      selectAll,
      selectAssistantOnly,
      clearSelection,
      toggleIndex,
      collectSelectedTurns,
      copySelected,
      exportSelectedMarkdown,
      refreshDockLocale,
      getState: () => ({
        active: state.active,
        platform: state.platform,
        turnCount: state.turns.length,
        selectedIndices: Array.from(state.selected).sort((a, b) => a - b)
      })
    };
  }

  // Auto-bind runtime listener inside browser tabs (idempotent across programmatic re-injection)
  if (typeof globalScope.window !== 'undefined' && typeof globalScope.document !== 'undefined' && !globalScope.__lossyInPageSelectorBound) {
    globalScope.__lossyInPageSelectorBound = true;
    const controller = createController(globalScope.document, globalScope.window);
    globalScope.__lossyInPageSelectorController = controller;

    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        if (chrome.runtime?.id && (!sender || sender.id !== chrome.runtime.id)) return false;
        if (!msg || typeof msg.action !== 'string') return false;
        if (msg.action === 'START_INPAGE_SELECTION') {
          const cur = controller.getState();
          sendResponse({ ok: true, ...(cur.active ? cur : controller.start()) });
          return false;
        }
        if (msg.action === 'TOGGLE_INPAGE_SELECTION') {
          sendResponse({ ok: true, ...controller.toggle() });
          return false;
        }
        if (msg.action === 'GET_INPAGE_SELECTION_STATE') {
          sendResponse({ ok: true, ...controller.getState() });
          return false;
        }
        if (msg.action === 'STOP_INPAGE_SELECTION') {
          sendResponse({ ok: true, ...controller.stop() });
          return false;
        }
        return false;
      });
    }
  }

  const api = {
    UI_ATTR,
    detectPlatform,
    findTurnElements,
    inferTurnRole,
    extractCleanTurnText,
    buildSelectedMarkdown,
    makeSafeFilename,
    setLanguage,
    tr,
    createController
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  globalScope.LossyInPageSelector = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
