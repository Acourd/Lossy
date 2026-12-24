/*
 * Lossy Launch Trailer Engine v2 — Linear / Raycast / Apple Precision Grammar
 * - Default language: EN (Reddit-ready) with real 2x HiDPI English screenshots.
 * - ZERO Ken Burns zoom / magnification: screenshots render locked at 1.0x crisp scale.
 * - Choreography: masked baseline typography, split-screen feature spotlight, animated
 *   cursor click beats, razor diagonal dark->light wipe, 2.5D multi-surface stack climax,
 *   and tactile WebAudio micro-clicks / filtered sweep / Cmaj9 resolution sting.
 * Zero external dependencies · Strict CSP (no eval, no inline handlers).
 */
(function () {
  'use strict';

  const DURATION = 22.0;
  const FPS = 60;
  const DISP_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", system-ui, sans-serif';
  const MONO_FONT = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

  function cubicBezier(x1, y1, x2, y2) {
    return function (t) {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      let u = t;
      for (let i = 0; i < 6; i++) {
        const inv = 1 - u;
        const bx = 3 * inv * inv * u * x1 + 3 * inv * u * u * x2 + u * u * u - t;
        const dx = 3 * inv * inv * x1 + 6 * inv * u * (x2 - x1) + 3 * u * u * (1 - x2);
        if (Math.abs(dx) < 1e-6) break;
        u = Math.max(0, Math.min(1, u - bx / dx));
      }
      const inv = 1 - u;
      return 3 * inv * inv * u * y1 + 3 * inv * u * u * y2 + u * u * u;
    };
  }

  // Snappy Linear/Raycast easing + viscous Apple precision settle
  const easeSnap = cubicBezier(0.16, 1, 0.3, 1);
  const easeViscous = cubicBezier(0.22, 1, 0.36, 1);
  const easeOutExit = cubicBezier(0.6, 0, 0.8, 0.2);

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const seg = (t, a, b) => clamp01((t - a) / (b - a));
  const lerp = (a, b, p) => a + (b - a) * p;

  const COPY = {
    en: {
      studioSub: 'Launch Trailer',
      capturesBtn: 'Captures',
      exportBtn: 'Export .mp4',
      exportBtnFallback: 'Export .webm',
      exporting: 'Rendering 60 fps…',
      drawerTitle: 'Real product captures',
      drawerHint: 'Uses the 2× HiDPI repo screenshots for the selected language, or drop new PNG/WebP files to swap them instantly without editing code.',
      resetBtn: 'Reset defaults',
      slotPopupDark: 'Dark popup',
      slotPopupLight: 'Light popup',
      slotWorkspace: 'Library',
      slotDocuments: 'Document Studio',
      customTag: 'Custom',
      assetFallback: 'Captures could not load from this path. Serve locally over HTTP or drop images in Captures.',
      exportUnsupported: 'Your browser does not support MediaRecorder MP4/WebM export.',
      acts: [
        { id: 'hook', label: '01 · HOOK', start: 0.0, end: 2.1 },
        { id: 'capture', label: '02 · CAPTURE', start: 2.1, end: 5.0 },
        { id: 'themes', label: '03 · THEMES', start: 5.0, end: 7.7 },
        { id: 'library', label: '04 · LIBRARY', start: 7.7, end: 11.4 },
        { id: 'studio', label: '05 · STUDIO', start: 11.4, end: 15.0 },
        { id: 'stack', label: '06 · SYSTEM', start: 15.0, end: 17.5 },
        { id: 'trust', label: '07 · PRIVACY', start: 17.5, end: 19.6 },
        { id: 'lockup', label: '08 · LOSSY', start: 19.6, end: 22.0 }
      ],
      hookWords: ['ChatGPT.', 'Gemini.', 'Claude.'],
      hookSub: 'One local space. Yours.',
      capEyebrow: '01 / CAPTURE',
      capLines: ['Save once.', 'Keep every', 'table & code block.'],
      capHint: 'MD · PDF · DOCX · HTML · Offline',
      themeEyebrow: '02 / CRYSTAL OBSIDIAN',
      themeTitle: 'Dark & Light.',
      themeSub: 'Auto-synced across every view.',
      libEyebrow: '03 / LIBRARY & PROJECTS',
      libTitle: 'Pick up where you stopped.',
      libPills: ['Projects', 'Local search', 'Clips'],
      studioEyebrow: '04 / DOCUMENT STUDIO',
      studioTitle: 'Real offline PDF. Zero server.',
      studioTag: 'Honest partial-capture notice',
      stackEyebrow: 'ALL IN YOUR BROWSER',
      stackTitle: 'Three views. One vault.',
      trustStats: [
        { big: '0', label: 'BACKEND SERVERS' },
        { big: '0', label: 'TELEMETRY' },
        { big: 'SHA-256', label: 'INTEGRITY RECEIPTS' }
      ],
      trustSub: 'Your conversations never leave your machine.',
      lockSub: 'Local-first AI context portability',
      lockPill: 'Open source · MIT'
    },
    es: {
      studioSub: 'Launch Trailer',
      capturesBtn: 'Capturas',
      exportBtn: 'Exportar .mp4',
      exportBtnFallback: 'Exportar .webm',
      exporting: 'Renderizando 60 fps…',
      drawerTitle: 'Capturas reales del producto',
      drawerHint: 'Usa las capturas 2× HiDPI del repositorio para el idioma activo, o arrastra PNG/WebP nuevos para probarlos sin editar código.',
      resetBtn: 'Restaurar originales',
      slotPopupDark: 'Popup oscuro',
      slotPopupLight: 'Popup claro',
      slotWorkspace: 'Biblioteca',
      slotDocuments: 'Estudio de Documentos',
      customTag: 'Personalizada',
      assetFallback: 'No se pudieron cargar capturas desde esta ruta. Ábrelo con un servidor HTTP local o usa el botón Capturas.',
      exportUnsupported: 'Tu navegador no soporta exportar MP4/WebM con MediaRecorder.',
      acts: [
        { id: 'hook', label: '01 · INTRO', start: 0.0, end: 2.1 },
        { id: 'capture', label: '02 · CAPTURA', start: 2.1, end: 5.0 },
        { id: 'themes', label: '03 · TEMAS', start: 5.0, end: 7.7 },
        { id: 'library', label: '04 · BIBLIOTECA', start: 7.7, end: 11.4 },
        { id: 'studio', label: '05 · ESTUDIO', start: 11.4, end: 15.0 },
        { id: 'stack', label: '06 · SISTEMA', start: 15.0, end: 17.5 },
        { id: 'trust', label: '07 · PRIVACIDAD', start: 17.5, end: 19.6 },
        { id: 'lockup', label: '08 · LOSSY', start: 19.6, end: 22.0 }
      ],
      hookWords: ['ChatGPT.', 'Gemini.', 'Claude.'],
      hookSub: 'Un solo espacio local. Tuyo.',
      capEyebrow: '01 / CAPTURA',
      capLines: ['Guarda una vez.', 'Conserva tablas', 'y bloques de código.'],
      capHint: 'MD · PDF · DOCX · HTML · Offline',
      themeEyebrow: '02 / CRYSTAL OBSIDIAN',
      themeTitle: 'Oscuro y claro.',
      themeSub: 'Sincronizado en cada vista.',
      libEyebrow: '03 / BIBLIOTECA Y PROYECTOS',
      libTitle: 'Retoma justo donde quedaste.',
      libPills: ['Proyectos', 'Búsqueda local', 'Clips'],
      studioEyebrow: '04 / ESTUDIO DE DOCUMENTOS',
      studioTitle: 'PDF real sin servidor.',
      studioTag: 'Aviso honesto de captura parcial',
      stackEyebrow: 'TODO EN TU NAVEGADOR',
      stackTitle: 'Tres vistas. Una bóveda.',
      trustStats: [
        { big: '0', label: 'SERVIDORES EXTERNOS' },
        { big: '0', label: 'TELEMETRÍA' },
        { big: 'SHA-256', label: 'RECIBOS DE INTEGRIDAD' }
      ],
      trustSub: 'Tus conversaciones nunca salen de tu equipo.',
      lockSub: 'Portabilidad local-first de contexto IA',
      lockPill: 'Código abierto · MIT'
    }
  };

  // Discrete frame-accurate audio cue schedule (seconds)
  const AUDIO_CUES = [
    { t: 0.05, type: 'sub', freq: 58 },
    { t: 0.08, type: 'tick', freq: 2400 },
    { t: 0.38, type: 'tick', freq: 2700 },
    { t: 0.68, type: 'tick', freq: 3100 },
    { t: 1.08, type: 'chime', freq: 587.33 },
    { t: 2.15, type: 'sub', freq: 65.41 },
    { t: 3.18, type: 'click' }, // cursor clicks "Update capture"
    { t: 3.95, type: 'tick', freq: 2600 },
    { t: 5.05, type: 'sub', freq: 62 },
    { t: 5.55, type: 'sweep' }, // diagonal blade dark->light
    { t: 6.55, type: 'chime', freq: 783.99 },
    { t: 7.75, type: 'sub', freq: 55 },
    { t: 8.55, type: 'tick', freq: 2200 },
    { t: 9.25, type: 'tick', freq: 2550 },
    { t: 9.95, type: 'tick', freq: 2950 },
    { t: 11.45, type: 'sub', freq: 65.41 },
    { t: 12.60, type: 'tick', freq: 2400 },
    { t: 13.78, type: 'click' }, // cursor clicks "Save PDF"
    { t: 15.05, type: 'sub', freq: 58 },
    { t: 15.22, type: 'tick', freq: 2300 },
    { t: 15.42, type: 'tick', freq: 2700 },
    { t: 15.62, type: 'tick', freq: 3200 },
    { t: 17.55, type: 'tick', freq: 2200 },
    { t: 17.95, type: 'tick', freq: 2600 },
    { t: 18.35, type: 'tick', freq: 3000 },
    { t: 19.65, type: 'lockup' }
  ];

  // State — ENGLISH DEFAULT (Reddit-ready)
  const state = {
    lang: 'en',
    aspect: '16:9',
    t: 0,
    playing: false,
    soundOn: true,
    exporting: false,
    lastFrameTs: 0,
    firedCueMask: new Set(),
    customUrls: {},
    images: { popupDark: null, popupLight: null, workspace: null, documents: null }
  };

  // DOM refs
  const canvas = document.getElementById('trailer-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const stageFrame = document.getElementById('stage-frame');
  const scrubber = document.getElementById('scrubber');
  const timecodeEl = document.getElementById('timecode');
  const actIndicatorEl = document.getElementById('act-indicator');
  const actTicksEl = document.getElementById('act-ticks');
  const assetNoticeEl = document.getElementById('asset-notice');
  const assetNoticeText = document.getElementById('asset-notice-text');
  const btnPlay = document.getElementById('btn-play');
  const iconPlay = document.getElementById('icon-play');
  const iconPause = document.getElementById('icon-pause');
  const btnRestart = document.getElementById('btn-restart');
  const btnAudio = document.getElementById('btn-audio');
  const iconSoundOn = document.getElementById('icon-sound-on');
  const iconSoundOff = document.getElementById('icon-sound-off');
  const btnAspect16 = document.getElementById('btn-aspect-16x9');
  const btnAspect9 = document.getElementById('btn-aspect-9x16');
  const btnLangEn = document.getElementById('btn-lang-en');
  const btnLangEs = document.getElementById('btn-lang-es');
  const btnToggleCaptures = document.getElementById('btn-toggle-captures');
  const capturesDrawer = document.getElementById('captures-drawer');
  const btnResetCaptures = document.getElementById('btn-reset-captures');
  const btnExport = document.getElementById('btn-export-webm');
  const exportOverlay = document.getElementById('export-overlay');
  const exportStatusText = document.getElementById('export-status-text');
  const exportPct = document.getElementById('export-pct');
  const exportBarFill = document.getElementById('export-bar-fill');

  // ---------------------------------------------------------------------------
  // WebAudio Tactile Sound Engine (Linear / Raycast style)
  // ---------------------------------------------------------------------------
  const audio = {
    ctx: null,
    master: null,
    mediaDest: null,
    noiseBuf: null,
    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return true;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = state.soundOn ? 0.8 : 0;

      // Short crisp room tail
      const len = Math.floor(this.ctx.sampleRate * 1.1);
      const ir = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.6) * 0.25;
        }
      }
      const conv = this.ctx.createConvolver();
      conv.buffer = ir;
      const wet = this.ctx.createGain();
      wet.gain.value = 0.28;
      const dry = this.ctx.createGain();
      dry.gain.value = 0.86;

      this.master.connect(dry);
      this.master.connect(conv);
      conv.connect(wet);

      this.mediaDest = this.ctx.createMediaStreamDestination();
      dry.connect(this.ctx.destination);
      wet.connect(this.ctx.destination);
      dry.connect(this.mediaDest);
      wet.connect(this.mediaDest);

      // Cached noise burst for ticks & sweep
      const nLen = Math.floor(this.ctx.sampleRate * 1.2);
      this.noiseBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
      const nd = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) nd[i] = Math.random() * 2 - 1;
      return true;
    },
    setMuted(muted) {
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.03);
      }
    },
    fire(cue) {
      if (!state.soundOn && !state.exporting) return;
      if (!this.ensure()) return;
      const now = this.ctx.currentTime;

      if (cue.type === 'tick') {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(cue.freq || 2600, now);
        bp.Q.value = 3.2;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
        src.connect(bp); bp.connect(g); g.connect(this.master);
        src.start(now); src.stop(now + 0.03);
      } else if (cue.type === 'click') {
        // Tactile dual-transient trackpad click
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(75, now + 0.022);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
        osc.connect(g); g.connect(this.master);
        osc.start(now); osc.stop(now + 0.04);
        this.fire({ type: 'tick', freq: 3400 });
      } else if (cue.type === 'sub') {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(cue.freq || 58, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(38, (cue.freq || 58) * 0.72), now + 0.35);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.17, now + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
        osc.connect(g); g.connect(this.master);
        osc.start(now); osc.stop(now + 0.46);
      } else if (cue.type === 'sweep') {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 1.6;
        bp.frequency.setValueAtTime(260, now);
        bp.frequency.exponentialRampToValueAtTime(2400, now + 0.55);
        bp.frequency.exponentialRampToValueAtTime(620, now + 0.95);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.085, now + 0.32);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
        src.connect(bp); bp.connect(g); g.connect(this.master);
        src.start(now); src.stop(now + 1.05);
      } else if (cue.type === 'chime') {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(cue.freq || 587.33, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.065, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
        osc.connect(g); g.connect(this.master);
        osc.start(now); osc.stop(now + 0.95);
      } else if (cue.type === 'lockup') {
        const chord = [130.81, 196.0, 246.94, 329.63, 587.33];
        chord.forEach((f, idx) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = idx === 2 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(f, now + idx * 0.035);
          g.gain.setValueAtTime(0.0001, now + idx * 0.035);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.06, now + idx * 0.035 + 0.06);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 2.15);
          osc.connect(g); g.connect(this.master);
          osc.start(now + idx * 0.035); osc.stop(now + 2.2);
        });
      }
    }
  };

  function processAudioCues(prevT, curT) {
    if (curT < prevT) state.firedCueMask.clear();
    AUDIO_CUES.forEach((cue, i) => {
      if (!state.firedCueMask.has(i) && curT >= cue.t && curT - cue.t < 0.25) {
        state.firedCueMask.add(i);
        audio.fire(cue);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Real 2x HiDPI Assets (strictly language-separated)
  // ---------------------------------------------------------------------------
  const DEFAULT_PATHS = {
    popupDark: (lang) => `../screenshots/${lang}/popup.png`,
    popupLight: (lang) => `../screenshots/${lang}/popup-light.png`,
    workspace: (lang) => `../screenshots/${lang}/biblioteca.png`,
    documents: (lang) => `../screenshots/${lang}/documents.png`
  };

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function reloadAssets() {
    let missing = 0;
    const keys = Object.keys(DEFAULT_PATHS);
    const loaded = await Promise.all(keys.map(async (key) => {
      const src = state.customUrls[key] || DEFAULT_PATHS[key](state.lang);
      const img = await loadImage(src);
      if (!img) missing++;
      const slotEl = document.getElementById('state-' + key);
      if (slotEl && !state.customUrls[key]) {
        slotEl.textContent = `HiDPI 2× · ${state.lang.toUpperCase()}`;
      }
      return [key, img];
    }));
    for (const [k, img] of loaded) state.images[k] = img;

    if (missing > 0) {
      assetNoticeText.textContent = COPY[state.lang].assetFallback;
      assetNoticeEl.classList.remove('hidden');
    } else {
      assetNoticeEl.classList.add('hidden');
    }
    renderFrame(state.t);
  }

  function applyCustomFile(slot, file) {
    if (!file || !/^image\/(png|jpeg|webp)$/i.test(file.type)) return;
    const prev = state.customUrls[slot];
    if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
    state.customUrls[slot] = URL.createObjectURL(file);
    const labelEl = document.getElementById('state-' + slot);
    if (labelEl) labelEl.textContent = `${COPY[state.lang].customTag} · ${file.name.slice(0, 16)}`;
    reloadAssets();
  }

  // ---------------------------------------------------------------------------
  // Primitives (Crystal Obsidian · ZERO screenshot zooming)
  // ---------------------------------------------------------------------------
  function roundRectPath(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  // Masked baseline-clipped text line reveal (Linear / Apple signature)
  function drawMaskedText(text, x, y, opts) {
    const {
      font,
      color = '#f4f5f7',
      align = 'left',
      progress = 1,
      size = 64,
      fillStyle = null
    } = opts;
    const p = clamp01(progress);
    if (p <= 0.005) return;
    const boxTop = y - size * 1.08;
    const boxH = size * 1.48;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, boxTop, ctx.canvas.width, boxH);
    ctx.clip();
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = fillStyle || color;
    ctx.globalAlpha = clamp01(p * 1.35);
    const dy = (1 - easeSnap(p)) * size * 0.96;
    ctx.fillText(text, x, y + dy);
    ctx.restore();
  }

  // Exact Lossy crystalline "L" mark from extension/icons/logo-lossy.svg
  function drawLossyMark(c, cx, cy, size, sheenPhase = -1) {
    const s = size / 512;
    c.save();
    c.translate(cx - size / 2, cy - size / 2);
    c.scale(s, s);

    const bodyGrad = c.createLinearGradient(132, 68, 392, 418);
    bodyGrad.addColorStop(0, '#FFFFFF');
    bodyGrad.addColorStop(0.55, '#E4E6EA');
    bodyGrad.addColorStop(1, '#A9AEB9');

    const facetGrad = c.createLinearGradient(132, 322, 188, 418);
    facetGrad.addColorStop(0, '#FFFFFF');
    facetGrad.addColorStop(1, '#C9CDD5');

    const drawShape = () => {
      c.beginPath();
      c.moveTo(132, 124);
      c.arc(188, 124, 56, Math.PI, 0, false);
      c.lineTo(244, 322);
      c.lineTo(354, 322);
      c.arc(354, 370, 48, -Math.PI / 2, Math.PI / 2, false);
      c.lineTo(188, 418);
      c.arc(188, 362, 56, Math.PI / 2, Math.PI, false);
      c.lineTo(132, 322);
      c.closePath();
    };

    drawShape();
    c.fillStyle = bodyGrad;
    c.fill();

    // Inner fold shadow
    c.beginPath();
    c.moveTo(160, 384);
    c.lineTo(244, 322);
    c.quadraticCurveTo(212, 354, 160, 384);
    c.closePath();
    c.fillStyle = 'rgba(5, 5, 6, 0.42)';
    c.fill();

    // Beveled facet
    c.beginPath();
    c.moveTo(132, 322);
    c.lineTo(160, 384);
    c.lineTo(188, 418);
    c.lineTo(132, 362);
    c.closePath();
    c.fillStyle = facetGrad;
    c.fill();

    if (sheenPhase >= 0 && sheenPhase <= 1) {
      c.save();
      drawShape();
      c.clip();
      const sx = lerp(-120, 560, sheenPhase);
      const sg = c.createLinearGradient(sx - 80, 0, sx + 80, 120);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.68)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sg;
      c.fillRect(0, 0, 512, 512);
      c.restore();
    }
    c.restore();
  }

  function drawGlassSquircle(cx, cy, size, radius, alpha, sheen = -1) {
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    const x = cx - size / 2;
    const y = cy - size / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 70;
    ctx.shadowOffsetY = 24;
    roundRectPath(ctx, x, y, size, size, radius);
    const bg = ctx.createLinearGradient(x, y, x + size, y + size);
    bg.addColorStop(0, 'rgba(255,255,255,0.14)');
    bg.addColorStop(0.5, 'rgba(255,255,255,0.04)');
    bg.addColorStop(1, 'rgba(255,255,255,0.015)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, x, y, size, size, radius);
    const rim = ctx.createLinearGradient(x, y, x, y + size);
    rim.addColorStop(0, 'rgba(255,255,255,0.44)');
    rim.addColorStop(1, 'rgba(255,255,255,0.10)');
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.stroke();

    drawLossyMark(ctx, cx, cy, size * 0.68, sheen);
    ctx.restore();
  }

  // Architectural blueprint backdrop (Linear signature)
  function drawBackdrop(w, h, t) {
    const bg = ctx.createLinearGradient(0, 0, w * 0.45, h);
    bg.addColorStop(0, '#040406');
    bg.addColorStop(0.5, '#090a0e');
    bg.addColorStop(1, '#020204');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle cool platinum radial aura shifting gently with scene
    const ax = w * (0.28 + Math.sin(t * 0.25) * 0.14);
    const ay = h * (0.24 + Math.cos(t * 0.20) * 0.10);
    const rg = ctx.createRadialGradient(ax, ay, 0, ax, ay, Math.max(w, h) * 0.52);
    rg.addColorStop(0, 'rgba(255,255,255,0.08)');
    rg.addColorStop(0.5, 'rgba(180,192,212,0.025)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    // Blueprint hairlines
    const step = Math.round(Math.min(w, h) * 0.08);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.032)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = step; x < w; x += step) {
      ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h);
    }
    for (let y = step; y < h; y += step) {
      ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();

    // Subtle crosshair coordinate dots at major intersections
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    for (let x = step * 2; x < w; x += step * 2) {
      for (let y = step * 2; y < h; y += step * 2) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    ctx.restore();

    // Soft vignette
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.46)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  // LOCK-OFF crisp image card (ZERO zoom/magnification unless cover pan is needed in 9:16!)
  function drawLockedFrame(img, fx, fy, fw, fh, opts = {}) {
    const {
      radius = 22,
      alpha = 1,
      sheen = -1,
      cover = false,
      panX = 0,
      shadowBlur = 72
    } = opts;
    if (alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = clamp01(alpha);

    // Ambient occlusion + elevation shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.82)';
    ctx.shadowBlur = shadowBlur;
    ctx.shadowOffsetY = 26;
    roundRectPath(ctx, fx, fy, fw, fh, radius);
    ctx.fillStyle = '#07080b';
    ctx.fill();
    ctx.restore();

    // Locked 1.0x image render
    ctx.save();
    roundRectPath(ctx, fx, fy, fw, fh, radius);
    ctx.clip();
    if (img && img.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (cover) {
        const ratio = Math.max(fw / img.naturalWidth, fh / img.naturalHeight);
        const dw = img.naturalWidth * ratio;
        const dh = img.naturalHeight * ratio;
        const maxShiftX = Math.max(0, (dw - fw) / 2);
        ctx.drawImage(img, fx + (fw - dw) / 2 - maxShiftX * panX, fy + (fh - dh) / 2, dw, dh);
      } else {
        ctx.drawImage(img, fx, fy, fw, fh);
      }
    } else {
      ctx.fillStyle = '#101116';
      ctx.fillRect(fx, fy, fw, fh);
    }

    // Specular edge sheen pass
    if (sheen >= 0 && sheen <= 1) {
      const sx = lerp(fx - fw * 0.4, fx + fw * 1.4, sheen);
      const sg = ctx.createLinearGradient(sx - fw * 0.16, fy, sx + fw * 0.16, fy + fh * 0.25);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.12)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(fx, fy, fw, fh);
    }
    ctx.restore();

    // Top specular glass rim border
    roundRectPath(ctx, fx, fy, fw, fh, radius);
    const rim = ctx.createLinearGradient(fx, fy, fx, fy + fh);
    rim.addColorStop(0, 'rgba(255,255,255,0.42)');
    rim.addColorStop(0.32, 'rgba(255,255,255,0.15)');
    rim.addColorStop(1, 'rgba(255,255,255,0.08)');
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  // Crisp glowing focus bracket highlighting a REAL element inside a locked screenshot
  function drawSpotlightBox(x, y, w, h, alpha, radius = 14) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    ctx.shadowColor = 'rgba(255,255,255,0.6)';
    ctx.shadowBlur = 18;
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Subtle interior tint
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fill();
    ctx.restore();
  }

  // Minimal macOS/Linear precision cursor + optional click ripple
  function drawCursor(x, y, alpha, clickProgress = -1) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);

    if (clickProgress >= 0 && clickProgress <= 1) {
      const rp = easeSnap(clickProgress);
      ctx.save();
      ctx.strokeStyle = `rgba(255,255,255,${(1 - rp) * 0.85})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 8 + rp * 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.translate(x, y);
    const scale = clickProgress >= 0 && clickProgress < 0.28 ? 0.86 : 1;
    ctx.scale(scale, scale);
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 32);
    ctx.lineTo(8, 25);
    ctx.lineTo(14, 37);
    ctx.lineTo(19, 34);
    ctx.lineTo(13, 22);
    ctx.lineTo(23, 22);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#090a0e';
    ctx.stroke();
    ctx.restore();
  }

  function drawPill(text, cx, cy, alpha, fontSize = 18, active = false) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    ctx.font = `600 ${fontSize}px ${MONO_FONT}`;
    const tw = ctx.measureText(text).width;
    const pw = tw + 34;
    const ph = fontSize + 24;
    roundRectPath(ctx, cx - pw / 2, cy - ph / 2, pw, ph, 999);
    ctx.fillStyle = active ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.065)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffffff' : 'rgba(255,255,255,0.20)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = active ? '#090a0e' : '#e4e7ef';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 1);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 8 High-Craft Acts (22.0s · English default · ZERO Ken Burns zoom)
  // ---------------------------------------------------------------------------
  function renderFrame(t) {
    const vertical = state.aspect === '9:16';
    const w = vertical ? 1080 : 1920;
    const h = vertical ? 1920 : 1080;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const c = COPY[state.lang];
    drawBackdrop(w, h, t);

    // -------------------------------------------------------------------------
    // ACT 0: RAPID KINETIC HOOK (0.0 – 2.1 s)
    // -------------------------------------------------------------------------
    if (t < 2.35) {
      const pExit = easeOutExit(seg(t, 1.85, 2.28));
      const baseAlpha = 1 - pExit;
      const wordSize = vertical ? 112 : 138;
      const lineGap = vertical ? 132 : 148;
      const startY = vertical ? h * 0.40 : h * 0.37;

      ctx.save();
      ctx.globalAlpha = baseAlpha;
      // Subtle vertical accent bar snapping in
      const barH = (vertical ? 380 : 410) * easeSnap(seg(t, 0.0, 0.55));
      const barX = vertical ? 96 : 240;
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(barX, startY - wordSize * 0.85, 3, barH);

      c.hookWords.forEach((word, idx) => {
        const pw = seg(t, idx * 0.28, idx * 0.28 + 0.45);
        const shade = idx === 2 ? '#ffffff' : idx === 1 ? '#dcdfe6' : '#a8aebc';
        drawMaskedText(word, barX + 36, startY + idx * lineGap - pExit * 26, {
          font: `700 ${wordSize}px ${DISP_FONT}`,
          color: shade,
          size: wordSize,
          progress: pw
        });
      });

      // Punchline divider + subline
      const pSub = seg(t, 0.98, 1.48);
      if (pSub > 0) {
        const lineW = (vertical ? 420 : 540) * easeSnap(pSub);
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(barX + 36, startY + lineGap * 2 + (vertical ? 64 : 56), lineW, 2);
        drawMaskedText(c.hookSub, barX + 36, startY + lineGap * 2 + (vertical ? 130 : 122), {
          font: `300 ${vertical ? 46 : 48}px ${DISP_FONT}`,
          color: '#f4f5f7',
          size: 48,
          progress: pSub
        });
      }
      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // ACT 1: SPLIT-SCREEN CAPTURE STAGE (2.1 – 5.0 s) — Locked 1.0x popup + cursor
    // -------------------------------------------------------------------------
    if (t >= 2.05 && t < 5.25) {
      const pIn = easeViscous(seg(t, 2.1, 2.75));
      const pOut = easeOutExit(seg(t, 4.65, 5.15));
      const alpha = pIn * (1 - pOut);

      const fh = vertical ? h * 0.54 : h * 0.78;
      const fw = fh * (800 / 1312);
      const fx = vertical ? (w - fw) / 2 : w * 0.14;
      const fy = (vertical ? h * 0.10 : (h - fh) / 2) + lerp(70, 0, pIn) - pOut * 28;

      drawLockedFrame(state.images.popupDark, fx, fy, fw, fh, {
        radius: vertical ? 30 : 26,
        alpha,
        sheen: seg(t, 2.6, 3.6)
      });

      // Exact spotlight on "Update capture" white button then quick-export strip
      const spotBtn = easeSnap(seg(t, 2.95, 3.35)) * (1 - easeSnap(seg(t, 3.75, 4.0)));
      drawSpotlightBox(fx + fw * 0.055, fy + fh * 0.355, fw * 0.745, fh * 0.09, alpha * spotBtn, 999);

      const spotRow = easeSnap(seg(t, 3.85, 4.2)) * (1 - pOut);
      drawSpotlightBox(fx + fw * 0.035, fy + fh * 0.505, fw * 0.93, fh * 0.095, alpha * spotRow, 14);

      // Animated pointer glides to "Update capture" and clicks cleanly
      const pMove1 = easeViscous(seg(t, 2.75, 3.16));
      const pMove2 = easeViscous(seg(t, 3.55, 4.05));
      const curX = t < 3.55
        ? lerp(fx + fw * 0.85, fx + fw * 0.45, pMove1)
        : lerp(fx + fw * 0.45, fx + fw * 0.62, pMove2);
      const curY = t < 3.55
        ? lerp(fy + fh * 0.62, fy + fh * 0.405, pMove1)
        : lerp(fy + fh * 0.405, fy + fh * 0.555, pMove2);
      const clickProg = t >= 3.18 && t <= 3.72 ? (t - 3.18) / 0.54 : -1;
      drawCursor(curX, curY, alpha * seg(t, 2.72, 2.95), clickProg);

      // Opposite clean editorial typography block (zero crowding)
      if (!vertical) {
        const tx = fx + fw + 120;
        const ty = h * 0.36;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `600 18px ${MONO_FONT}`;
        ctx.fillStyle = '#9ca2b0';
        ctx.textAlign = 'left';
        ctx.fillText(c.capEyebrow, tx, ty - 68);
        c.capLines.forEach((line, idx) => {
          drawMaskedText(line, tx, ty + idx * 78, {
            font: `${idx === 0 ? 700 : 300} 66px ${DISP_FONT}`,
            color: idx === 0 ? '#ffffff' : '#d5d9e3',
            size: 66,
            progress: seg(t, 2.25 + idx * 0.14, 2.85 + idx * 0.14)
          });
        });
        ctx.font = `500 20px ${MONO_FONT}`;
        ctx.fillStyle = '#8b91a0';
        ctx.globalAlpha = alpha * seg(t, 3.0, 3.5);
        ctx.fillText(c.capHint, tx, ty + 270);
        ctx.restore();
      } else {
        const ty = h * 0.75;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `600 20px ${MONO_FONT}`;
        ctx.fillStyle = '#9ca2b0';
        ctx.textAlign = 'center';
        ctx.fillText(c.capEyebrow, w / 2, ty - 48);
        drawMaskedText(`${c.capLines[0]} ${c.capLines[1]}`, w / 2, ty + 18, {
          font: `600 50px ${DISP_FONT}`,
          color: '#ffffff',
          align: 'center',
          size: 50,
          progress: seg(t, 2.25, 2.85)
        });
        ctx.font = `400 28px ${DISP_FONT}`;
        ctx.fillStyle = '#9ea4b3';
        ctx.fillText(c.capHint, w / 2, ty + 78);
        ctx.restore();
      }
    }

    // -------------------------------------------------------------------------
    // ACT 2: DARK ↔ LIGHT RAZOR DIAGONAL WIPE (5.0 – 7.7 s) — Locked 1.0x
    // -------------------------------------------------------------------------
    if (t >= 4.95 && t < 7.9) {
      const pIn = easeViscous(seg(t, 5.0, 5.5));
      const pOut = easeOutExit(seg(t, 7.25, 7.75));
      const alpha = pIn * (1 - pOut);
      const fh = vertical ? h * 0.58 : h * 0.74;
      const fw = fh * (800 / 1312);
      const fx = (w - fw) / 2;
      const fy = vertical ? h * 0.12 : h * 0.085;
      const wipe = easeSnap(seg(t, 5.45, 6.75));

      drawLockedFrame(state.images.popupDark, fx, fy, fw, fh, { radius: vertical ? 32 : 26, alpha });

      if (wipe > 0.005) {
        const edgeX = lerp(fx - fh * 0.45, fx + fw + fh * 0.25, wipe);
        ctx.save();
        roundRectPath(ctx, fx, fy, fw, fh, vertical ? 32 : 26);
        ctx.clip();
        ctx.beginPath();
        ctx.moveTo(fx - 40, fy - 40);
        ctx.lineTo(edgeX, fy - 40);
        ctx.lineTo(edgeX - fh * 0.36, fy + fh + 40);
        ctx.lineTo(fx - 40, fy + fh + 40);
        ctx.closePath();
        ctx.clip();
        drawLockedFrame(state.images.popupLight, fx, fy, fw, fh, { radius: vertical ? 32 : 26, alpha, shadowBlur: 0 });
        ctx.restore();

        if (wipe > 0.02 && wipe < 0.98) {
          ctx.save();
          roundRectPath(ctx, fx, fy, fw, fh, vertical ? 32 : 26);
          ctx.clip();
          ctx.strokeStyle = 'rgba(255,255,255,0.95)';
          ctx.lineWidth = 4;
          ctx.shadowColor = '#ffffff';
          ctx.shadowBlur = 22;
          ctx.beginPath();
          ctx.moveTo(edgeX, fy);
          ctx.lineTo(edgeX - fh * 0.36, fy + fh);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Clean theme indicator pills flanking bottom
      const py = vertical ? h * 0.80 : h * 0.905;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `600 ${vertical ? 20 : 16}px ${MONO_FONT}`;
      ctx.fillStyle = '#9ca2b0';
      ctx.textAlign = 'center';
      ctx.fillText(c.themeEyebrow, w / 2, py - (vertical ? 44 : 34));
      drawMaskedText(`${c.themeTitle}  ${c.themeSub}`, w / 2, py + 14, {
        font: `300 ${vertical ? 36 : 34}px ${DISP_FONT}`,
        color: '#f4f5f7',
        align: 'center',
        size: 36,
        progress: seg(t, 5.15, 5.65)
      });
      if (!vertical) {
        drawPill('DARK', fx - 120, fy + fh * 0.5, alpha, 16, wipe < 0.5);
        drawPill('LIGHT', fx + fw + 120, fy + fh * 0.5, alpha, 16, wipe >= 0.5);
      }
      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // ACT 3: LIBRARY LOCK-OFF CHOREOGRAPHY (7.7 – 11.4 s) — Sequential card focus
    // -------------------------------------------------------------------------
    if (t >= 7.65 && t < 11.6) {
      const pIn = easeViscous(seg(t, 7.7, 8.3));
      const pOut = easeOutExit(seg(t, 10.85, 11.45));
      const alpha = pIn * (1 - pOut);

      const fh = vertical ? h * 0.52 : h * 0.72;
      const fw = vertical ? w * 0.88 : fh * (2560 / 1560);
      const fx = (w - fw) / 2;
      const fy = (vertical ? h * 0.17 : h * 0.085) + lerp(44, 0, pIn) - pOut * 20;

      drawLockedFrame(state.images.workspace, fx, fy, fw, fh, {
        radius: vertical ? 26 : 22,
        alpha,
        cover: vertical,
        panX: vertical ? lerp(-0.85, 0.72, easeViscous(seg(t, 8.0, 10.8))) : 0,
        sheen: seg(t, 8.2, 10.2)
      });

      // Exact sequential spotlight trace over real EN project cards in 16:9
      if (!vertical) {
        const cards = [
          { x: 0.214, y: 0.506, w: 0.244, h: 0.305, a: 8.45, b: 9.15 },
          { x: 0.470, y: 0.506, w: 0.244, h: 0.305, a: 9.15, b: 9.85 },
          { x: 0.726, y: 0.506, w: 0.244, h: 0.305, a: 9.85, b: 10.65 }
        ];
        cards.forEach((card) => {
          const sa = easeSnap(seg(t, card.a, card.a + 0.18)) * (1 - easeSnap(seg(t, card.b - 0.14, card.b)));
          drawSpotlightBox(fx + fw * card.x, fy + fh * card.y, fw * card.w, fh * card.h, alpha * sa, 16);
        });
      }

      // Clean caption & pills strictly BELOW the frame (zero overlap)
      const capY = vertical ? h * 0.80 : h * 0.885;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `600 ${vertical ? 20 : 16}px ${MONO_FONT}`;
      ctx.fillStyle = '#9ca2b0';
      ctx.textAlign = 'center';
      ctx.fillText(c.libEyebrow, w / 2, capY - 22);
      drawMaskedText(c.libTitle, w / 2, capY + 28, {
        font: `300 ${vertical ? 44 : 38}px ${DISP_FONT}`,
        color: '#ffffff',
        align: 'center',
        size: 40,
        progress: seg(t, 7.9, 8.4)
      });
      if (vertical) {
        c.libPills.forEach((p, idx) => {
          drawPill(p, w / 2 + (idx - 1) * 230, capY + 96, alpha * seg(t, 8.2 + idx * 0.15, 8.7 + idx * 0.15), 18, false);
        });
      }
      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // ACT 4: HONEST DOCUMENT STUDIO (11.4 – 15.0 s) — Locked 1.0x + pointer click
    // -------------------------------------------------------------------------
    if (t >= 11.35 && t < 15.2) {
      const pIn = easeViscous(seg(t, 11.4, 12.0));
      const pOut = easeOutExit(seg(t, 14.5, 15.05));
      const alpha = pIn * (1 - pOut);

      const fh = vertical ? h * 0.52 : h * 0.72;
      const fw = vertical ? w * 0.88 : fh * (2560 / 1560);
      const fx = (w - fw) / 2;
      const fy = (vertical ? h * 0.17 : h * 0.085) + lerp(44, 0, pIn) - pOut * 20;

      drawLockedFrame(state.images.documents, fx, fy, fw, fh, {
        radius: vertical ? 26 : 22,
        alpha,
        cover: vertical,
        panX: vertical ? lerp(-0.82, 0.65, easeViscous(seg(t, 11.7, 14.3))) : 0,
        sheen: seg(t, 11.9, 13.7)
      });

      if (!vertical) {
        // Spotlight on REAL amber partial-capture honesty banner
        const sBanner = easeSnap(seg(t, 12.45, 12.75)) * (1 - easeSnap(seg(t, 13.35, 13.55)));
        drawSpotlightBox(fx + fw * 0.30, fy + fh * 0.198, fw * 0.675, fh * 0.056, alpha * sBanner, 10);

        // Spotlight + cursor click on REAL "Save PDF" button
        const sBtn = easeSnap(seg(t, 13.5, 13.78)) * (1 - pOut);
        drawSpotlightBox(fx + fw * 0.908, fy + fh * 0.02, fw * 0.072, fh * 0.052, alpha * sBtn, 10);

        const move = easeViscous(seg(t, 13.15, 13.74));
        const curX = lerp(fx + fw * 0.64, fx + fw * 0.944, move);
        const curY = lerp(fy + fh * 0.23, fy + fh * 0.048, move);
        const clickP = t >= 13.78 && t <= 14.32 ? (t - 13.78) / 0.54 : -1;
        drawCursor(curX, curY, alpha * seg(t, 13.1, 13.3), clickP);
      }

      const capY = vertical ? h * 0.80 : h * 0.885;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `600 ${vertical ? 20 : 16}px ${MONO_FONT}`;
      ctx.fillStyle = '#9ca2b0';
      ctx.textAlign = 'center';
      ctx.fillText(c.studioEyebrow, w / 2, capY - 22);
      drawMaskedText(c.studioTitle, w / 2, capY + 28, {
        font: `300 ${vertical ? 44 : 38}px ${DISP_FONT}`,
        color: '#ffffff',
        align: 'center',
        size: 40,
        progress: seg(t, 11.6, 12.1)
      });
      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // ACT 5: 2.5D MULTI-SURFACE STACK CLIMAX (15.0 – 17.5 s) — Three views at once
    // -------------------------------------------------------------------------
    if (t >= 14.95 && t < 17.75) {
      const pOut = easeOutExit(seg(t, 17.05, 17.55));
      const pWs = easeSnap(seg(t, 15.05, 15.65));
      const pDoc = easeSnap(seg(t, 15.25, 15.85));
      const pPop = easeSnap(seg(t, 15.45, 16.05));

      if (!vertical) {
        // Back-center: Library
        const w1 = 980, h1 = w1 * (1560 / 2560);
        drawLockedFrame(state.images.workspace, (w - w1) / 2 - 40, 120 + lerp(60, 0, pWs), w1, h1, {
          radius: 18, alpha: pWs * (1 - pOut) * 0.96, shadowBlur: 60
        });
        // Right-mid: Document Studio
        const w2 = 760, h2 = w2 * (1560 / 2560);
        drawLockedFrame(state.images.documents, w * 0.50, 340 + lerp(80, 0, pDoc), w2, h2, {
          radius: 18, alpha: pDoc * (1 - pOut), shadowBlur: 75
        });
        // Front-left: Popup Dark
        const h3 = 640, w3 = h3 * (800 / 1312);
        drawLockedFrame(state.images.popupDark, 155, 220 + lerp(96, 0, pPop), w3, h3, {
          radius: 24, alpha: pPop * (1 - pOut), shadowBlur: 90, sheen: seg(t, 16.0, 16.9)
        });

        ctx.save();
        ctx.globalAlpha = (1 - pOut) * seg(t, 15.5, 16.0);
        ctx.textAlign = 'center';
        ctx.font = `600 16px ${MONO_FONT}`;
        ctx.fillStyle = '#9ca2b0';
        ctx.fillText(c.stackEyebrow, w / 2, 922);
        drawMaskedText(c.stackTitle, w / 2, 976, {
          font: `600 44px ${DISP_FONT}`,
          color: '#ffffff',
          align: 'center',
          size: 44,
          progress: seg(t, 15.5, 16.1)
        });
        ctx.restore();
      } else {
        // Clean vertical cascade of all 3 real EN views
        const w1 = 880, h1 = w1 * (1560 / 2560);
        drawLockedFrame(state.images.workspace, (w - w1) / 2, 260 + lerp(50, 0, pWs), w1, h1, {
          radius: 20, alpha: pWs * (1 - pOut), shadowBlur: 60
        });
        const w2 = 820, h2 = w2 * (1560 / 2560);
        drawLockedFrame(state.images.documents, (w - w2) / 2 + 24, 650 + lerp(70, 0, pDoc), w2, h2, {
          radius: 20, alpha: pDoc * (1 - pOut), shadowBlur: 70
        });
        const h3 = 680, w3 = h3 * (800 / 1312);
        drawLockedFrame(state.images.popupDark, (w - w3) / 2 - 140, 880 + lerp(90, 0, pPop), w3, h3, {
          radius: 26, alpha: pPop * (1 - pOut), shadowBlur: 85
        });

        ctx.save();
        ctx.globalAlpha = (1 - pOut) * seg(t, 15.5, 16.0);
        ctx.textAlign = 'center';
        ctx.font = `600 20px ${MONO_FONT}`;
        ctx.fillStyle = '#9ca2b0';
        ctx.fillText(c.stackEyebrow, w / 2, 1680);
        drawMaskedText(c.stackTitle, w / 2, 1742, {
          font: `600 50px ${DISP_FONT}`,
          color: '#ffffff',
          align: 'center',
          size: 50,
          progress: seg(t, 15.5, 16.1)
        });
        ctx.restore();
      }
    }

    // -------------------------------------------------------------------------
    // ACT 6: RAPID TRUST STRIP (17.5 – 19.6 s) — Zero backend / tracking / SHA-256
    // -------------------------------------------------------------------------
    if (t >= 17.45 && t < 19.8) {
      const pOut = easeOutExit(seg(t, 19.15, 19.62));
      const baseAlpha = 1 - pOut;
      ctx.save();
      ctx.globalAlpha = baseAlpha;

      if (!vertical) {
        const colW = 460;
        const startX = w / 2 - colW;
        c.trustStats.forEach((item, idx) => {
          const px = seg(t, 17.5 + idx * 0.32, 17.95 + idx * 0.32);
          const cx = startX + idx * colW;
          if (idx > 0) {
            ctx.fillStyle = 'rgba(255,255,255,0.12)';
            ctx.fillRect(cx - colW / 2, h * 0.36, 1.5, 156 * easeSnap(px));
          }
          drawMaskedText(item.big, cx, h * 0.455, {
            font: `700 ${item.big.length > 3 ? 72 : 112}px ${DISP_FONT}`,
            color: '#ffffff',
            align: 'center',
            size: 112,
            progress: px
          });
          ctx.save();
          ctx.globalAlpha = baseAlpha * px;
          ctx.font = `600 17px ${MONO_FONT}`;
          ctx.fillStyle = '#9ca2b0';
          ctx.textAlign = 'center';
          ctx.fillText(item.label, cx, h * 0.515);
          ctx.restore();
        });
      } else {
        c.trustStats.forEach((item, idx) => {
          const px = seg(t, 17.5 + idx * 0.30, 17.95 + idx * 0.30);
          const cy = 620 + idx * 270;
          drawMaskedText(item.big, w / 2, cy, {
            font: `700 ${item.big.length > 3 ? 86 : 120}px ${DISP_FONT}`,
            color: '#ffffff',
            align: 'center',
            size: 120,
            progress: px
          });
          ctx.save();
          ctx.globalAlpha = baseAlpha * px;
          ctx.font = `600 22px ${MONO_FONT}`;
          ctx.fillStyle = '#9ca2b0';
          ctx.textAlign = 'center';
          ctx.fillText(item.label, w / 2, cy + 54);
          ctx.restore();
        });
      }

      ctx.globalAlpha = baseAlpha * seg(t, 18.2, 18.75);
      ctx.font = `300 ${vertical ? 36 : 30}px ${DISP_FONT}`;
      ctx.fillStyle = '#b4bac8';
      ctx.textAlign = 'center';
      ctx.fillText(c.trustSub, w / 2, vertical ? 1520 : h * 0.665);
      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // ACT 7: FINAL BRAND LOCKUP (19.6 – 22.0 s)
    // -------------------------------------------------------------------------
    if (t >= 19.55) {
      const pIn = easeViscous(seg(t, 19.6, 20.35));
      const logoSize = vertical ? 216 : 184;
      const cy = vertical ? h * 0.40 : h * 0.365;
      const lift = lerp(28, 0, pIn);

      drawGlassSquircle(w / 2, cy + lift, logoSize, logoSize * 0.24, pIn, seg(t, 20.0, 21.35));

      ctx.save();
      ctx.globalAlpha = pIn;
      ctx.textAlign = 'center';
      const wg = ctx.createLinearGradient(w / 2 - 200, cy + 120, w / 2 + 200, cy + 280);
      wg.addColorStop(0, '#ffffff');
      wg.addColorStop(1, '#b8becb');
      drawMaskedText('Lossy', w / 2, cy + logoSize * 1.15 + lift, {
        font: `700 ${vertical ? 128 : 132}px ${DISP_FONT}`,
        fillStyle: wg,
        align: 'center',
        size: 132,
        progress: seg(t, 19.75, 20.45)
      });

      ctx.font = `300 ${vertical ? 36 : 32}px ${DISP_FONT}`;
      ctx.fillStyle = '#b4bac8';
      ctx.fillText(c.lockSub, w / 2, cy + logoSize * 1.15 + (vertical ? 78 : 74) + lift);
      drawPill(c.lockPill, w / 2, cy + logoSize * 1.15 + (vertical ? 156 : 144) + lift, seg(t, 20.1, 20.6), vertical ? 22 : 18, false);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Transport, Scrubber, Locale, Aspect & .webm Export
  // ---------------------------------------------------------------------------
  function currentActIndex(t) {
    const acts = COPY[state.lang].acts;
    for (let i = acts.length - 1; i >= 0; i--) {
      if (t >= acts[i].start) return i;
    }
    return 0;
  }

  function buildActTicks() {
    actTicksEl.innerHTML = '';
    for (const act of COPY[state.lang].acts) {
      if (act.start === 0) continue;
      const el = document.createElement('span');
      el.className = 'act-tick';
      el.style.left = `${(act.start / DURATION) * 100}%`;
      actTicksEl.appendChild(el);
    }
  }

  function updateUI() {
    scrubber.value = state.t.toFixed(2);
    timecodeEl.textContent = `${state.t.toFixed(1).padStart(4, '0')} / ${DURATION.toFixed(1)} s`;
    actIndicatorEl.textContent = COPY[state.lang].acts[currentActIndex(state.t)].label;
    iconPlay.classList.toggle('hidden', state.playing);
    iconPause.classList.toggle('hidden', !state.playing);
    iconSoundOn.classList.toggle('hidden', !state.soundOn);
    iconSoundOff.classList.toggle('hidden', state.soundOn);
    btnAudio.setAttribute('aria-pressed', String(state.soundOn));
    const exportLabelEl = document.getElementById('export-label');
    if (exportLabelEl) {
      const c = COPY[state.lang];
      exportLabelEl.textContent = pickExportFormat(state.soundOn).ext === 'mp4' ? c.exportBtn : c.exportBtnFallback;
    }
  }

  function applyLocaleStrings() {
    const c = COPY[state.lang];
    document.documentElement.lang = state.lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (c[key]) el.textContent = c[key];
    });
    btnLangEn.classList.toggle('is-active', state.lang === 'en');
    btnLangEn.setAttribute('aria-pressed', String(state.lang === 'en'));
    btnLangEs.classList.toggle('is-active', state.lang === 'es');
    btnLangEs.setAttribute('aria-pressed', String(state.lang === 'es'));
    buildActTicks();
    updateUI();
  }

  function setAspect(aspect) {
    state.aspect = aspect;
    stageFrame.classList.toggle('is-16x9', aspect === '16:9');
    stageFrame.classList.toggle('is-9x16', aspect === '9:16');
    btnAspect16.classList.toggle('is-active', aspect === '16:9');
    btnAspect16.setAttribute('aria-pressed', String(aspect === '16:9'));
    btnAspect9.classList.toggle('is-active', aspect === '9:16');
    btnAspect9.setAttribute('aria-pressed', String(aspect === '9:16'));
    renderFrame(state.t);
  }

  function tick(ts) {
    if (!state.playing) return;
    if (!state.lastFrameTs) state.lastFrameTs = ts;
    const prevT = state.t;
    const dt = Math.min(0.05, (ts - state.lastFrameTs) / 1000);
    state.lastFrameTs = ts;
    state.t += dt;

    if (state.t >= DURATION) {
      if (state.exporting) {
        state.t = DURATION;
        renderFrame(state.t);
        updateUI();
        return;
      }
      state.t = 0;
      state.firedCueMask.clear();
    }

    processAudioCues(prevT, state.t);
    renderFrame(state.t);
    updateUI();
    requestAnimationFrame(tick);
  }

  function play() {
    if (state.playing) return;
    if (state.t >= DURATION - 0.05) {
      state.t = 0;
      state.firedCueMask.clear();
    }
    audio.ensure();
    state.playing = true;
    state.lastFrameTs = 0;
    processAudioCues(state.t - 0.01, state.t);
    updateUI();
    requestAnimationFrame(tick);
  }

  function pause() {
    state.playing = false;
    state.lastFrameTs = 0;
    updateUI();
  }

  function getExportCandidates(withAudio) {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
      return [{ mimeType: '', ext: 'webm' }];
    }
    // Note: avc1.64002a = H.264 High Level 4.2 (supports 1080p60). Avoid Level 4.0 (424028),
    // which rejects/drops 1080p60 frames in Chromium/Helium and produces 0-byte files.
    const list = withAudio
      ? [
          { mimeType: 'video/mp4;codecs="avc1.64002a,mp4a.40.2"', ext: 'mp4' },
          { mimeType: 'video/mp4;codecs="avc1,mp4a.40.2"', ext: 'mp4' },
          { mimeType: 'video/mp4;codecs="avc1.64002a,opus"', ext: 'mp4' },
          { mimeType: 'video/mp4;codecs="avc1,opus"', ext: 'mp4' },
          { mimeType: 'video/mp4', ext: 'mp4' },
          { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
          { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
          { mimeType: 'video/webm', ext: 'webm' }
        ]
      : [
          { mimeType: 'video/mp4;codecs="avc1.64002a"', ext: 'mp4' },
          { mimeType: 'video/mp4;codecs=avc1', ext: 'mp4' },
          { mimeType: 'video/mp4', ext: 'mp4' },
          { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
          { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
          { mimeType: 'video/webm', ext: 'webm' }
        ];
    const supported = list.filter((c) => {
      try { return MediaRecorder.isTypeSupported(c.mimeType); } catch (_) { return false; }
    });
    return supported.length ? supported : [{ mimeType: '', ext: 'webm' }];
  }

  function pickExportFormat(withAudio) {
    return getExportCandidates(withAudio)[0];
  }

  function triggerDownload(blob, ext) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lossy-launch-trailer-${state.lang}-${state.aspect.replace(':', 'x')}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function runSingleExportAttempt(candidates, attemptIdx) {
    const fmt = candidates[attemptIdx];
    if (!fmt) {
      state.exporting = false;
      btnExport.disabled = false;
      exportOverlay.classList.add('hidden');
      assetNoticeText.textContent = COPY[state.lang].exportUnsupported;
      assetNoticeEl.classList.remove('hidden');
      return;
    }

    const useMp4SafeFps = fmt.ext === 'mp4' ? 30 : FPS;
    const videoStream = canvas.captureStream(useMp4SafeFps);
    const stream = new MediaStream(videoStream.getVideoTracks());

    // Keep audio clock flowing from t=0 so Chromium's muxer never stalls on silent lead-in
    let keepaliveOsc = null;
    let keepaliveGain = null;
    const hasAudio = state.soundOn && audio.ensure() && audio.mediaDest;
    if (hasAudio) {
      try {
        keepaliveOsc = audio.ctx.createOscillator();
        keepaliveGain = audio.ctx.createGain();
        keepaliveGain.gain.value = 0.00001;
        keepaliveOsc.frequency.value = 440;
        keepaliveOsc.connect(keepaliveGain);
        keepaliveGain.connect(audio.mediaDest);
        keepaliveOsc.start();
      } catch (_) { /* ignore */ }
      for (const track of audio.mediaDest.stream.getAudioTracks()) stream.addTrack(track);
    }

    const stopKeepalive = () => {
      if (keepaliveOsc) {
        try { keepaliveOsc.stop(); keepaliveOsc.disconnect(); } catch (_) { /* ignore */ }
        keepaliveOsc = null;
      }
      if (keepaliveGain) {
        try { keepaliveGain.disconnect(); } catch (_) { /* ignore */ }
        keepaliveGain = null;
      }
    };

    let recorder;
    try {
      const opts = fmt.mimeType
        ? { mimeType: fmt.mimeType, videoBitsPerSecond: 8_000_000 }
        : { videoBitsPerSecond: 8_000_000 };
      recorder = new MediaRecorder(stream, opts);
    } catch (err) {
      stopKeepalive();
      console.warn('[Lossy Trailer] Recorder init failed for', fmt.mimeType, err);
      runSingleExportAttempt(candidates, attemptIdx + 1);
      return;
    }

    const chunks = [];
    let failed = false;
    let rafId = 0;

    recorder.addEventListener('dataavailable', (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    });

    recorder.addEventListener('error', (e) => {
      failed = true;
      console.warn('[Lossy Trailer] MediaRecorder error for', fmt.mimeType, e && e.error);
      try { if (recorder.state !== 'inactive') recorder.stop(); } catch (_) { /* ignore */ }
    });

    recorder.addEventListener('stop', () => {
      if (rafId) cancelAnimationFrame(rafId);
      stopKeepalive();
      const blob = new Blob(chunks, { type: fmt.mimeType || (fmt.ext === 'mp4' ? 'video/mp4' : 'video/webm') });

      // Never download a 0-byte empty file: retry with next supported codec automatically
      if (failed || blob.size < 1024) {
        console.warn('[Lossy Trailer] Empty/failed output for', fmt.mimeType, 'bytes=', blob.size, '-> trying next codec');
        if (attemptIdx + 1 < candidates.length) {
          exportStatusText.textContent = `Retrying (${candidates[attemptIdx + 1].ext.toUpperCase()})…`;
          state.t = 0;
          state.firedCueMask.clear();
          renderFrame(0);
          runSingleExportAttempt(candidates, attemptIdx + 1);
          return;
        }
        state.exporting = false;
        btnExport.disabled = false;
        exportOverlay.classList.add('hidden');
        assetNoticeText.textContent = state.lang === 'es'
          ? 'El navegador generó un archivo vacío. Prueba con la barra de formato o Chrome/Edge.'
          : 'Browser produced an empty video file. Try exporting with Chrome/Edge or WebM fallback.';
        assetNoticeEl.classList.remove('hidden');
        pause();
        return;
      }

      triggerDownload(blob, fmt.ext);
      const mb = (blob.size / (1024 * 1024)).toFixed(2);
      assetNoticeText.textContent = state.lang === 'es'
        ? `Exportado: .${fmt.ext} (${mb} MB · ${fmt.mimeType || 'auto'})`
        : `Exported: .${fmt.ext} (${mb} MB · ${fmt.mimeType || 'auto'})`;
      assetNoticeEl.classList.remove('hidden');
      state.exporting = false;
      btnExport.disabled = false;
      exportOverlay.classList.add('hidden');
      pause();
    });

    pause();
    state.t = 0;
    state.firedCueMask.clear();
    renderFrame(0);
    exportStatusText.textContent = `${COPY[state.lang].exporting} (.${fmt.ext})`;
    exportPct.textContent = '0%';
    exportBarFill.style.width = '0%';

    // Start without tiny timeslice so Chromium MP4 muxer writes a complete valid container on stop()
    recorder.start();
    state.playing = true;
    const startWall = performance.now();

    function pump() {
      if (failed || recorder.state === 'inactive') return;
      const prevT = state.t;
      const elapsed = (performance.now() - startWall) / 1000;
      state.t = Math.min(DURATION, elapsed);
      processAudioCues(prevT, state.t);
      renderFrame(state.t);
      updateUI();
      const pct = Math.min(100, Math.round((state.t / DURATION) * 100));
      exportPct.textContent = `${pct}%`;
      exportBarFill.style.width = `${pct}%`;
      if (elapsed >= DURATION + 0.25) {
        try { if (typeof recorder.requestData === 'function') recorder.requestData(); } catch (_) { /* ignore */ }
        try { recorder.stop(); } catch (_) { /* ignore */ }
        return;
      }
      rafId = requestAnimationFrame(pump);
    }
    rafId = requestAnimationFrame(pump);
  }

  function exportVideo() {
    if (state.exporting) return;
    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      assetNoticeText.textContent = COPY[state.lang].exportUnsupported;
      assetNoticeEl.classList.remove('hidden');
      return;
    }
    state.exporting = true;
    btnExport.disabled = true;
    assetNoticeEl.classList.add('hidden');
    exportOverlay.classList.remove('hidden');
    const candidates = getExportCandidates(Boolean(state.soundOn));
    runSingleExportAttempt(candidates, 0);
  }

  // Event bindings (strict CSP — zero inline handlers)
  btnPlay.addEventListener('click', () => (state.playing ? pause() : play()));
  btnRestart.addEventListener('click', () => {
    state.t = 0;
    state.firedCueMask.clear();
    renderFrame(0);
    updateUI();
    if (!state.playing) play();
  });
  btnAudio.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    audio.setMuted(!state.soundOn);
    updateUI();
  });
  scrubber.addEventListener('input', () => {
    pause();
    state.t = Math.max(0, Math.min(DURATION, Number(scrubber.value) || 0));
    state.firedCueMask.clear();
    renderFrame(state.t);
    updateUI();
  });
  btnAspect16.addEventListener('click', () => setAspect('16:9'));
  btnAspect9.addEventListener('click', () => setAspect('9:16'));
  btnLangEn.addEventListener('click', () => { state.lang = 'en'; applyLocaleStrings(); reloadAssets(); });
  btnLangEs.addEventListener('click', () => { state.lang = 'es'; applyLocaleStrings(); reloadAssets(); });
  btnToggleCaptures.addEventListener('click', () => {
    const open = capturesDrawer.classList.toggle('hidden') === false;
    btnToggleCaptures.setAttribute('aria-expanded', String(open));
  });
  btnResetCaptures.addEventListener('click', () => {
    for (const url of Object.values(state.customUrls)) {
      if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
    }
    state.customUrls = {};
    reloadAssets();
  });
  document.querySelectorAll('[data-slot-input]').forEach((input) => {
    input.addEventListener('change', () => {
      const slot = input.getAttribute('data-slot-input');
      if (input.files && input.files[0]) applyCustomFile(slot, input.files[0]);
    });
  });
  document.querySelectorAll('.drop-slot').forEach((slotEl) => {
    slotEl.addEventListener('dragover', (e) => { e.preventDefault(); slotEl.classList.add('is-dragover'); });
    slotEl.addEventListener('dragleave', () => slotEl.classList.remove('is-dragover'));
    slotEl.addEventListener('drop', (e) => {
      e.preventDefault();
      slotEl.classList.remove('is-dragover');
      const slot = slotEl.getAttribute('data-slot');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) applyCustomFile(slot, file);
    });
  });
  btnExport.addEventListener('click', exportVideo);
  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); state.playing ? pause() : play(); }
  });

  window.__LOSSY_TRAILER__ = {
    seek(t) {
      pause();
      state.t = Math.max(0, Math.min(DURATION, Number(t) || 0));
      renderFrame(state.t);
      updateUI();
      return { t: state.t, aspect: state.aspect, lang: state.lang };
    },
    setAspect(a) { setAspect(a); },
    setLang(l) { state.lang = l === 'es' ? 'es' : 'en'; applyLocaleStrings(); return reloadAssets(); }
  };

  // Boot (EN default; supports ?lang=en|es&aspect=16x9|9x16&t=seconds)
  const params = new URLSearchParams(window.location.search);
  const initLang = params.get('lang');
  const initAspect = params.get('aspect');
  const initT = Number(params.get('t'));
  if (initLang === 'es' || initLang === 'en') state.lang = initLang;
  if (initAspect === '9x16' || initAspect === '9:16') setAspect('9:16');
  if (Number.isFinite(initT) && initT > 0) state.t = Math.min(DURATION, initT);
  applyLocaleStrings();
  reloadAssets();
})();
