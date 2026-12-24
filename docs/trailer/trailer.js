/*
 * Lossy Crystal Obsidian Motion Trailer Engine
 * 60 fps deterministic Canvas2D renderer + WebAudio glass synthesizer + MediaRecorder .webm exporter.
 * Zero external dependencies · CSP strict (no eval, no inline handlers).
 */
(function () {
  'use strict';

  const DURATION = 24.0;
  const FPS = 60;

  // Crystal Obsidian viscous & precision curves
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

  const easeCrystal = cubicBezier(0.22, 1, 0.36, 1);
  const easePrecision = cubicBezier(0.16, 1, 0.3, 1);
  const easeInOut = cubicBezier(0.42, 0, 0.18, 1);

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const seg = (t, a, b) => clamp01((t - a) / (b - a));
  const lerp = (a, b, p) => a + (b - a) * p;

  const COPY = {
    es: {
      studioSub: 'Motion Trailer',
      capturesBtn: 'Capturas',
      exportBtn: 'Exportar .webm',
      exporting: 'Renderizando 60 fps…',
      drawerTitle: 'Capturas reales del producto',
      drawerHint: 'Usa las capturas 2× HiDPI del repositorio o arrastra nuevas imágenes PNG/WebP para probarlas al instante sin tocar código.',
      resetBtn: 'Restaurar originales',
      slotPopupDark: 'Popup oscuro',
      slotPopupLight: 'Popup claro',
      slotWorkspace: 'Biblioteca',
      slotDocuments: 'Estudio de Documentos',
      customTag: 'Personalizada',
      assetFallback: 'No se pudieron cargar capturas desde esta ruta. Ábrelo con un servidor local o usa el botón Capturas.',
      exportUnsupported: 'Tu navegador no soporta MediaRecorder .webm.',
      acts: [
        { id: 'intro', label: '01 · INTRO', start: 0.0, end: 2.6 },
        { id: 'platforms', label: '02 · ORIGEN', start: 2.6, end: 4.8 },
        { id: 'popup', label: '03 · CAPTURA', start: 4.8, end: 8.2 },
        { id: 'theme', label: '04 · TEMAS', start: 8.2, end: 11.4 },
        { id: 'library', label: '05 · BIBLIOTECA', start: 11.4, end: 15.2 },
        { id: 'studio', label: '06 · ESTUDIO', start: 15.2, end: 19.0 },
        { id: 'integrity', label: '07 · INTEGRIDAD', start: 19.0, end: 21.4 },
        { id: 'outro', label: '08 · LOSSY', start: 21.4, end: 24.0 }
      ],
      act0Eyebrow: 'PRESENTAMOS',
      act0Title: 'Cada conversación.',
      act0Accent: 'Tuya.',
      act1Eyebrow: 'UN SOLO ESPACIO LOCAL',
      act1Title: 'ChatGPT · Gemini · Claude',
      act1Sub: 'Sin cambiar tu flujo diario',
      act2Eyebrow: 'CAPTURA EN UN CLIC',
      act2Title: 'Conserva mensajes, tablas y código',
      act3Eyebrow: 'CRYSTAL OBSIDIAN',
      act3Title: 'Oscuro y claro. Un solo toque.',
      act4Eyebrow: 'BIBLIOTECA LOCAL',
      act4Title: 'Organiza cada proyecto',
      act5Eyebrow: 'ESTUDIO DE DOCUMENTOS',
      act5Title: 'PDF, DOCX y ZIP sin servidor',
      act6Eyebrow: 'RECIBO DE INTEGRIDAD',
      act6Title: 'Sin servidores. Sin cuentas.',
      act6Sub: 'VERIFICADO · SHA-256 · 0 BACKEND',
      act7Sub: 'Portabilidad local-first de contexto IA',
      act7Pill: 'Código abierto · MIT'
    },
    en: {
      studioSub: 'Motion Trailer',
      capturesBtn: 'Captures',
      exportBtn: 'Export .webm',
      exporting: 'Rendering 60 fps…',
      drawerTitle: 'Real product captures',
      drawerHint: 'Uses the 2× HiDPI repo screenshots by default, or drop new PNG/WebP images to preview instantly without touching code.',
      resetBtn: 'Reset defaults',
      slotPopupDark: 'Dark popup',
      slotPopupLight: 'Light popup',
      slotWorkspace: 'Library',
      slotDocuments: 'Document Studio',
      customTag: 'Custom',
      assetFallback: 'Captures could not load from this path. Open via a local HTTP server or drop them in Captures.',
      exportUnsupported: 'Your browser does not support MediaRecorder .webm.',
      acts: [
        { id: 'intro', label: '01 · INTRO', start: 0.0, end: 2.6 },
        { id: 'platforms', label: '02 · SOURCE', start: 2.6, end: 4.8 },
        { id: 'popup', label: '03 · CAPTURE', start: 4.8, end: 8.2 },
        { id: 'theme', label: '04 · THEMES', start: 8.2, end: 11.4 },
        { id: 'library', label: '05 · LIBRARY', start: 11.4, end: 15.2 },
        { id: 'studio', label: '06 · STUDIO', start: 15.2, end: 19.0 },
        { id: 'integrity', label: '07 · INTEGRITY', start: 19.0, end: 21.4 },
        { id: 'outro', label: '08 · LOSSY', start: 21.4, end: 24.0 }
      ],
      act0Eyebrow: 'INTRODUCING',
      act0Title: 'Every conversation.',
      act0Accent: 'Yours.',
      act1Eyebrow: 'ONE LOCAL SPACE',
      act1Title: 'ChatGPT · Gemini · Claude',
      act1Sub: 'Right inside your browser',
      act2Eyebrow: 'ONE-CLICK CAPTURE',
      act2Title: 'Keep messages, tables & code',
      act3Eyebrow: 'CRYSTAL OBSIDIAN',
      act3Title: 'Dark and light. Perfectly sharp.',
      act4Eyebrow: 'LOCAL LIBRARY',
      act4Title: 'Organize every project',
      act5Eyebrow: 'DOCUMENT STUDIO',
      act5Title: 'Offline PDF, DOCX & ZIP',
      act6Eyebrow: 'INTEGRITY RECEIPT',
      act6Title: 'No servers. No accounts.',
      act6Sub: 'VERIFIED · SHA-256 · 0 BACKEND',
      act7Sub: 'Local-first AI context portability',
      act7Pill: 'Open source · MIT'
    }
  };

  // Ambient dust particles (deterministic, zero flicker)
  const PARTICLES = Array.from({ length: 34 }, (_, i) => {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const f1 = s - Math.floor(s);
    const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
    const f2 = s2 - Math.floor(s2);
    const s3 = Math.sin(i * 419.2 + 71.9) * 43758.5453;
    const f3 = s3 - Math.floor(s3);
    return { x: f1, y: f2, r: 0.7 + f3 * 1.9, speed: 0.008 + f3 * 0.016, alpha: 0.08 + f2 * 0.16 };
  });

  // State
  const state = {
    lang: 'es',
    aspect: '16:9',
    t: 0,
    playing: false,
    soundOn: true,
    exporting: false,
    lastFrameTs: 0,
    lastTriggeredAct: -1,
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
  const btnLangEs = document.getElementById('btn-lang-es');
  const btnLangEn = document.getElementById('btn-lang-en');
  const btnToggleCaptures = document.getElementById('btn-toggle-captures');
  const capturesDrawer = document.getElementById('captures-drawer');
  const btnResetCaptures = document.getElementById('btn-reset-captures');
  const btnExport = document.getElementById('btn-export-webm');
  const exportLabel = document.getElementById('export-label');
  const exportOverlay = document.getElementById('export-overlay');
  const exportStatusText = document.getElementById('export-status-text');
  const exportPct = document.getElementById('export-pct');
  const exportBarFill = document.getElementById('export-bar-fill');

  // ---------------------------------------------------------------------------
  // WebAudio Crystal Obsidian Harmonic Synthesizer
  // ---------------------------------------------------------------------------
  const audio = {
    ctx: null,
    master: null,
    reverb: null,
    mediaDest: null,
    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return true;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = state.soundOn ? 0.72 : 0;

      // Soft convolution reverb tail (synthetic glass hall)
      const len = Math.floor(this.ctx.sampleRate * 1.9);
      const impulse = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = impulse.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          const env = Math.pow(1 - i / len, 2.8);
          d[i] = (Math.sin(i * 0.017 + ch) * 0.15 + (Math.random() * 2 - 1) * 0.85) * env * 0.35;
        }
      }
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = impulse;
      const wet = this.ctx.createGain();
      wet.gain.value = 0.42;
      const dry = this.ctx.createGain();
      dry.gain.value = 0.78;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2600;
      lp.Q.value = 0.6;

      this.master.connect(lp);
      lp.connect(dry);
      lp.connect(this.reverb);
      this.reverb.connect(wet);

      this.mediaDest = this.ctx.createMediaStreamDestination();
      dry.connect(this.ctx.destination);
      wet.connect(this.ctx.destination);
      dry.connect(this.mediaDest);
      wet.connect(this.mediaDest);
      return true;
    },
    setMuted(muted) {
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
      }
    },
    tone(freq, startOffset, dur, gainPeak, type = 'sine') {
      if (!this.ensure()) return;
      const now = this.ctx.currentTime + startOffset;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.22, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    },
    glassChime(freq, gainPeak = 0.085) {
      this.tone(freq, 0, 1.35, gainPeak, 'sine');
      this.tone(freq * 2.002, 0.01, 0.9, gainPeak * 0.28, 'triangle');
    },
    triggerAct(actIndex) {
      if (!state.soundOn && !state.exporting) return;
      if (!this.ensure()) return;
      switch (actIndex) {
        case 0: // Opening glass chord (C3-G3-D4-E4)
          this.tone(130.81, 0.0, 2.8, 0.12, 'sine');
          this.tone(196.00, 0.08, 2.5, 0.075, 'triangle');
          this.tone(293.66, 0.18, 2.2, 0.055, 'sine');
          this.glassChime(587.33, 0.055);
          break;
        case 1:
          this.glassChime(440.00, 0.06);
          break;
        case 2: // Capture stage swell
          this.tone(146.83, 0.0, 3.0, 0.09, 'sine');
          this.glassChime(523.25, 0.07);
          break;
        case 3: // Light/Dark wipe crystal sweep
          this.tone(220.00, 0.0, 2.6, 0.07, 'triangle');
          this.glassChime(659.25, 0.065);
          this.tone(987.77, 0.55, 1.4, 0.04, 'sine');
          break;
        case 4: // Library warm chord
          this.tone(164.81, 0.0, 3.2, 0.095, 'sine');
          this.tone(246.94, 0.1, 2.9, 0.06, 'triangle');
          this.glassChime(493.88, 0.06);
          break;
        case 5: // Studio reveal
          this.tone(130.81, 0.0, 3.2, 0.09, 'sine');
          this.glassChime(587.33, 0.06);
          break;
        case 6: // SHA-256 integrity precision tick
          this.tone(110.00, 0.0, 2.0, 0.1, 'sine');
          this.tone(1318.51, 0.04, 0.25, 0.045, 'sine');
          this.tone(1567.98, 0.38, 0.45, 0.035, 'sine');
          break;
        case 7: // Final crystalline lockup resolution (Cmaj9)
          this.tone(130.81, 0.0, 2.6, 0.13, 'sine');
          this.tone(196.00, 0.05, 2.5, 0.08, 'sine');
          this.tone(246.94, 0.12, 2.4, 0.065, 'triangle');
          this.tone(329.63, 0.20, 2.3, 0.06, 'sine');
          this.glassChime(587.33, 0.065);
          break;
        default:
          break;
      }
    }
  };

  // ---------------------------------------------------------------------------
  // Image asset management (real 2x HiDPI repo PNGs + custom drop overrides)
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
    const url = URL.createObjectURL(file);
    state.customUrls[slot] = url;
    const labelEl = document.getElementById('state-' + slot);
    if (labelEl) labelEl.textContent = `${COPY[state.lang].customTag} · ${file.name.slice(0, 18)}`;
    reloadAssets();
  }

  // ---------------------------------------------------------------------------
  // Canvas Drawing Primitives (Crystal Obsidian)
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

  // Exact crystalline Lossy "L" vector from extension/icons/logo-lossy.svg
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

    // Stem
    c.beginPath();
    c.moveTo(132, 124);
    c.arc(188, 124, 56, Math.PI, 0, false);
    c.lineTo(244, 322);
    c.lineTo(160, 384);
    c.lineTo(132, 322);
    c.closePath();
    c.fillStyle = bodyGrad;
    c.fill();

    // Foot
    c.beginPath();
    c.moveTo(160, 384);
    c.lineTo(244, 322);
    c.lineTo(354, 322);
    c.arc(354, 370, 48, -Math.PI / 2, Math.PI / 2, false);
    c.lineTo(188, 418);
    c.arc(188, 362, 56, Math.PI / 2, Math.PI, false);
    c.lineTo(132, 322);
    c.closePath();
    c.fillStyle = bodyGrad;
    c.fill();

    // Fold shadow
    c.beginPath();
    c.moveTo(160, 384);
    c.lineTo(244, 322);
    c.quadraticCurveTo(212, 354, 160, 384);
    c.closePath();
    c.fillStyle = 'rgba(5, 5, 6, 0.45)';
    c.fill();

    // Facet
    c.beginPath();
    c.moveTo(132, 322);
    c.lineTo(160, 384);
    c.lineTo(188, 418);
    c.lineTo(132, 362);
    c.closePath();
    c.fillStyle = facetGrad;
    c.fill();

    // Specular sweep across the L
    if (sheenPhase >= 0 && sheenPhase <= 1) {
      c.save();
      c.beginPath();
      c.moveTo(132, 124);
      c.arc(188, 124, 56, Math.PI, 0, false);
      c.lineTo(244, 322);
      c.lineTo(354, 322);
      c.arc(354, 370, 48, -Math.PI / 2, Math.PI / 2, false);
      c.lineTo(188, 418);
      c.arc(188, 362, 56, Math.PI / 2, Math.PI, false);
      c.closePath();
      c.clip();
      const sx = lerp(-120, 560, sheenPhase);
      const sg = c.createLinearGradient(sx - 90, 0, sx + 90, 120);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.62)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sg;
      c.fillRect(0, 0, 512, 512);
      c.restore();
    }
    c.restore();
  }

  function drawObsidianBackdrop(w, h, t) {
    const base = ctx.createLinearGradient(0, 0, w * 0.6, h);
    base.addColorStop(0, '#050508');
    base.addColorStop(0.5, '#0b0c10');
    base.addColorStop(1, '#030305');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // Subtle moving caustic glow
    const gx1 = w * (0.22 + Math.sin(t * 0.35) * 0.06);
    const gy1 = h * (0.20 + Math.cos(t * 0.28) * 0.05);
    const rad1 = Math.max(w, h) * 0.56;
    const g1 = ctx.createRadialGradient(gx1, gy1, 0, gx1, gy1, rad1);
    g1.addColorStop(0, 'rgba(255, 255, 255, 0.095)');
    g1.addColorStop(0.45, 'rgba(195, 204, 220, 0.032)');
    g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const gx2 = w * (0.82 - Math.sin(t * 0.26) * 0.05);
    const gy2 = h * (0.84 - Math.cos(t * 0.31) * 0.04);
    const rad2 = Math.max(w, h) * 0.48;
    const g2 = ctx.createRadialGradient(gx2, gy2, 0, gx2, gy2, rad2);
    g2.addColorStop(0, 'rgba(180, 190, 210, 0.075)');
    g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    // Architectural subtle grid masked to center
    const step = Math.round(Math.min(w, h) * 0.085);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.028)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = step; x < w; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = step; y < h; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();
    ctx.restore();

    // Soft dust motes
    ctx.save();
    for (const p of PARTICLES) {
      const px = ((p.x + t * p.speed * 0.35) % 1) * w;
      const py = ((p.y - t * p.speed * 0.5 + 10) % 1) * h;
      ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha * 0.55})`;
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Gentle vignette
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  function drawEyebrow(text, x, y, size, alpha) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    ctx.font = `600 ${Math.round(size)}px ${getComputedStyle(document.documentElement).getPropertyValue('--font-mono') || 'monospace'}`;
    ctx.fillStyle = '#a3a8b5';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const spaced = text.toUpperCase().split('').join('\u200A');
    ctx.fillText(spaced, x, y);
    ctx.restore();
  }

  function drawCaptionBar(eyebrow, title, w, h, vertical, alpha, yOffset = 0) {
    if (alpha <= 0.01) return;
    const cx = w / 2;
    const y = vertical ? h * 0.875 + yOffset : h * 0.905 + yOffset;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    const monoFont = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
    const dispFont = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", system-ui, sans-serif';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${vertical ? 22 : 17}px ${monoFont}`;
    ctx.fillStyle = '#9ca2b0';
    ctx.fillText(eyebrow.toUpperCase(), cx, y - (vertical ? 34 : 26));

    ctx.font = `300 ${vertical ? 42 : 34}px ${dispFont}`;
    ctx.fillStyle = '#f4f5f7';
    ctx.fillText(title, cx, y + (vertical ? 12 : 10));
    ctx.restore();
  }

  function drawFramedImage(img, frameX, frameY, frameW, frameH, opts = {}) {
    const {
      radius = 28,
      scale = 1,
      panX = 0,
      panY = 0,
      cover = false,
      sheen = -1,
      alpha = 1
    } = opts;
    if (alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = clamp01(alpha);

    // Ambient drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = 72;
    ctx.shadowOffsetY = 28;
    roundRectPath(ctx, frameX, frameY, frameW, frameH, radius);
    ctx.fillStyle = '#07080b';
    ctx.fill();
    ctx.restore();

    // Clip and render image
    ctx.save();
    roundRectPath(ctx, frameX, frameY, frameW, frameH, radius);
    ctx.clip();

    if (img && img.naturalWidth > 0) {
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const ratio = cover
        ? Math.max(frameW / iw, frameH / ih) * scale
        : Math.min(frameW / iw, frameH / ih) * scale;
      const dw = iw * ratio;
      const dh = ih * ratio;
      const maxShiftX = Math.max(0, (dw - frameW) / 2);
      const maxShiftY = Math.max(0, (dh - frameH) / 2);
      const dx = frameX + (frameW - dw) / 2 - maxShiftX * panX;
      const dy = frameY + (frameH - dh) / 2 - maxShiftY * panY;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, dx, dy, dw, dh);
    } else {
      ctx.fillStyle = '#111216';
      ctx.fillRect(frameX, frameY, frameW, frameH);
    }

    // Diagonal glass sheen sweep
    if (sheen >= 0 && sheen <= 1) {
      const sx = lerp(frameX - frameW * 0.45, frameX + frameW * 1.45, sheen);
      const sg = ctx.createLinearGradient(sx - frameW * 0.22, frameY, sx + frameW * 0.22, frameY + frameH * 0.35);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.14)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(frameX, frameY, frameW, frameH);
    }
    ctx.restore();

    // Specular rim border
    roundRectPath(ctx, frameX, frameY, frameW, frameH, radius);
    const borderGrad = ctx.createLinearGradient(frameX, frameY, frameX, frameY + frameH);
    borderGrad.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
    borderGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0.14)');
    borderGrad.addColorStop(1, 'rgba(255, 255, 255, 0.08)');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  function drawGlassSquircle(cx, cy, size, radius, alpha, sheen = -1) {
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    const x = cx - size / 2;
    const y = cy - size / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 64;
    ctx.shadowOffsetY = 22;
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
    rim.addColorStop(0, 'rgba(255,255,255,0.42)');
    rim.addColorStop(1, 'rgba(255,255,255,0.10)');
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.stroke();

    drawLossyMark(ctx, cx, cy, size * 0.68, sheen);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 8 Cinematic Acts (Anti-PowerPoint: 1 clear hero focus per shot)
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
    const dispFont = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", system-ui, sans-serif';
    const monoFont = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

    drawObsidianBackdrop(w, h, t);

    // ACT 0: Opening Title Card (0.0 – 2.6 s)
    if (t < 2.9) {
      const pIn = easeCrystal(seg(t, 0.0, 1.1));
      const pOut = easeInOut(seg(t, 2.2, 2.8));
      const alpha = pIn * (1 - pOut);
      const lift = lerp(34, 0, pIn) - pOut * 18;
      const logoSize = vertical ? 210 : 176;
      const cy = vertical ? h * 0.42 : h * 0.39;

      // Soft caustic ring behind emblem
      ctx.save();
      ctx.globalAlpha = alpha * 0.35;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(w / 2, cy + lift, logoSize * (0.68 + pIn * 0.14), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      drawGlassSquircle(w / 2, cy + lift, logoSize * lerp(0.88, 1, pIn), logoSize * 0.24, alpha, seg(t, 0.55, 1.85));

      ctx.save();
      ctx.globalAlpha = alpha * easeCrystal(seg(t, 0.35, 1.15));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const titleTop = cy + logoSize * 1.10 + lift;
      ctx.font = `600 ${vertical ? 20 : 17}px ${monoFont}`;
      ctx.fillStyle = '#9ca2b0';
      ctx.fillText(c.act0Eyebrow, w / 2, titleTop);

      const titleSize = vertical ? 72 : 76;
      ctx.font = `200 ${titleSize}px ${dispFont}`;
      ctx.fillStyle = '#f4f5f7';
      ctx.fillText(c.act0Title, w / 2, titleTop + (vertical ? 78 : 74));

      ctx.font = `600 ${titleSize}px ${dispFont}`;
      const tg = ctx.createLinearGradient(w / 2 - 200, 0, w / 2 + 200, 0);
      tg.addColorStop(0, '#ffffff');
      tg.addColorStop(1, '#adb3c0');
      ctx.fillStyle = tg;
      ctx.fillText(c.act0Accent, w / 2, titleTop + (vertical ? 160 : 158));
      ctx.restore();
    }

    // ACT 1: Platform Beat Title Card (2.6 – 4.8 s)
    if (t >= 2.5 && t < 5.1) {
      const pIn = easeCrystal(seg(t, 2.6, 3.45));
      const pOut = easeInOut(seg(t, 4.35, 5.0));
      const alpha = pIn * (1 - pOut);
      const lift = lerp(28, 0, pIn) - pOut * 16;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${vertical ? 21 : 17}px ${monoFont}`;
      ctx.fillStyle = '#9ca2b0';
      ctx.fillText(c.act1Eyebrow, w / 2, h * 0.43 + lift);

      ctx.font = `300 ${vertical ? 64 : 78}px ${dispFont}`;
      const tg = ctx.createLinearGradient(w / 2 - 420, 0, w / 2 + 420, 0);
      tg.addColorStop(0, '#d6dae3');
      tg.addColorStop(0.5, '#ffffff');
      tg.addColorStop(1, '#c3c8d4');
      ctx.fillStyle = tg;
      ctx.fillText(c.act1Title, w / 2, h * 0.505 + lift);

      // Minimal hairline divider expanding outward
      const lineW = (vertical ? 420 : 540) * easePrecision(seg(t, 2.85, 3.8));
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(w / 2 - lineW / 2, h * 0.568 + lift);
      ctx.lineTo(w / 2 + lineW / 2, h * 0.568 + lift);
      ctx.stroke();

      ctx.font = `400 ${vertical ? 30 : 26}px ${dispFont}`;
      ctx.fillStyle = '#9fa5b4';
      ctx.fillText(c.act1Sub, w / 2, h * 0.615 + lift);
      ctx.restore();
    }

    // ACT 2: Hero Capture Stage — Dark Popup (4.8 – 8.2 s)
    if (t >= 4.7 && t < 8.4) {
      const pIn = easeCrystal(seg(t, 4.8, 5.65));
      const pOut = easeInOut(seg(t, 7.85, 8.3));
      const pDrift = seg(t, 4.8, 8.2);
      const alpha = pIn * (1 - pOut);
      const fh = vertical ? h * 0.62 : h * 0.72;
      const fw = fh * (800 / 1312);
      const fx = (w - fw) / 2;
      const fy = (vertical ? h * 0.145 : h * 0.085) + lerp(48, 0, pIn);

      drawFramedImage(state.images.popupDark, fx, fy, fw, fh, {
        radius: vertical ? 34 : 26,
        scale: lerp(1.0, 1.05, pDrift),
        sheen: seg(t, 5.4, 7.2),
        alpha
      });
      drawCaptionBar(c.act2Eyebrow, c.act2Title, w, h, vertical, alpha, lerp(16, 0, pIn));
    }

    // ACT 3: Diagonal Crystal Wipe — Dark ↔ Light Mode (8.2 – 11.4 s)
    if (t >= 8.15 && t < 11.7) {
      const pIn = easeCrystal(seg(t, 8.2, 8.8));
      const pOut = easeInOut(seg(t, 10.9, 11.6));
      const alpha = pIn * (1 - pOut);
      const fh = vertical ? h * 0.62 : h * 0.72;
      const fw = fh * (800 / 1312);
      const fx = (w - fw) / 2;
      const fy = vertical ? h * 0.145 : h * 0.085;
      const wipe = easePrecision(seg(t, 8.75, 10.25));

      // Base dark popup
      drawFramedImage(state.images.popupDark, fx, fy, fw, fh, {
        radius: vertical ? 34 : 26,
        scale: 1.02,
        alpha
      });

      // Diagonal prism reveal for Light Mode popup (highlights fixed obsidian logo!)
      if (wipe > 0.005) {
        const edgeX = lerp(fx - fh * 0.55, fx + fw + fh * 0.15, wipe);
        ctx.save();
        roundRectPath(ctx, fx, fy, fw, fh, vertical ? 34 : 26);
        ctx.clip();
        ctx.beginPath();
        ctx.moveTo(fx - 40, fy - 40);
        ctx.lineTo(edgeX, fy - 40);
        ctx.lineTo(edgeX - fh * 0.38, fy + fh + 40);
        ctx.lineTo(fx - 40, fy + fh + 40);
        ctx.closePath();
        ctx.clip();
        drawFramedImage(state.images.popupLight, fx, fy, fw, fh, {
          radius: vertical ? 34 : 26,
          scale: 1.02,
          alpha
        });
        ctx.restore();

        // Luminous diagonal prism seam line
        if (wipe > 0.02 && wipe < 0.98) {
          ctx.save();
          roundRectPath(ctx, fx, fy, fw, fh, vertical ? 34 : 26);
          ctx.clip();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.lineWidth = 4;
          ctx.shadowColor = '#ffffff';
          ctx.shadowBlur = 24;
          ctx.beginPath();
          ctx.moveTo(edgeX, fy);
          ctx.lineTo(edgeX - fh * 0.38, fy + fh);
          ctx.stroke();
          ctx.restore();
        }
      }

      drawCaptionBar(c.act3Eyebrow, c.act3Title, w, h, vertical, alpha, 0);
    }

    // ACT 4: Hero Capture Stage — Library Workspace (11.4 – 15.2 s)
    if (t >= 11.3 && t < 15.5) {
      const pIn = easeCrystal(seg(t, 11.4, 12.25));
      const pOut = easeInOut(seg(t, 14.6, 15.4));
      const pDrift = seg(t, 11.4, 15.2);
      const alpha = pIn * (1 - pOut);
      const fh = vertical ? h * 0.54 : h * 0.72;
      const fw = vertical ? w * 0.88 : fh * (2560 / 1560);
      const fx = (w - fw) / 2;
      const fy = (vertical ? h * 0.21 : h * 0.085) + lerp(36, 0, pIn);

      drawFramedImage(state.images.workspace, fx, fy, fw, fh, {
        radius: vertical ? 28 : 22,
        scale: vertical ? 1.08 : lerp(1.0, 1.07, pDrift),
        cover: vertical,
        panX: vertical ? lerp(-0.82, 0.68, easeInOut(pDrift)) : lerp(-0.15, 0.15, pDrift),
        panY: lerp(-0.18, 0.12, pDrift),
        sheen: seg(t, 12.1, 14.1),
        alpha
      });
      drawCaptionBar(c.act4Eyebrow, c.act4Title, w, h, vertical, alpha, lerp(16, 0, pIn));
    }

    // ACT 5: Hero Capture Stage — Document Studio (15.2 – 19.0 s)
    if (t >= 15.1 && t < 19.3) {
      const pIn = easeCrystal(seg(t, 15.2, 16.05));
      const pOut = easeInOut(seg(t, 18.4, 19.2));
      const pDrift = seg(t, 15.2, 19.0);
      const alpha = pIn * (1 - pOut);
      const fh = vertical ? h * 0.54 : h * 0.72;
      const fw = vertical ? w * 0.88 : fh * (2560 / 1560);
      const fx = (w - fw) / 2;
      const fy = (vertical ? h * 0.21 : h * 0.085) + lerp(36, 0, pIn);

      drawFramedImage(state.images.documents, fx, fy, fw, fh, {
        radius: vertical ? 28 : 22,
        scale: vertical ? 1.06 : lerp(1.0, 1.06, pDrift),
        cover: vertical,
        panX: vertical ? lerp(-0.85, 0.62, easeInOut(pDrift)) : 0,
        panY: lerp(-0.1, 0.18, pDrift),
        sheen: seg(t, 15.9, 17.9),
        alpha
      });
      drawCaptionBar(c.act5Eyebrow, c.act5Title, w, h, vertical, alpha, lerp(16, 0, pIn));
    }

    // ACT 6: Integrity Receipt Beat (19.0 – 21.4 s)
    if (t >= 18.9 && t < 21.7) {
      const pIn = easeCrystal(seg(t, 19.0, 19.7));
      const pOut = easeInOut(seg(t, 20.95, 21.6));
      const alpha = pIn * (1 - pOut);
      const lift = lerp(26, 0, pIn) - pOut * 14;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Monospace status capsule (minimal single-focus mark)
      const pillW = vertical ? 560 : 520;
      const pillH = vertical ? 64 : 54;
      roundRectPath(ctx, (w - pillW) / 2, h * 0.415 - pillH / 2 + lift, pillW, pillH, 999);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = `600 ${vertical ? 22 : 18}px ${monoFont}`;
      ctx.fillStyle = '#e5e8f0';
      ctx.fillText(c.act6Sub, w / 2, h * 0.415 + lift);

      ctx.font = `300 ${vertical ? 64 : 74}px ${dispFont}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(c.act6Title, w / 2, h * 0.525 + lift);
      drawEyebrow(c.act6Eyebrow, w / 2, h * 0.605 + lift, vertical ? 20 : 16, alpha * 0.9);
      ctx.restore();
    }

    // ACT 7: Final Brand Lockup (21.4 – 24.0 s)
    if (t >= 21.3) {
      const pIn = easeCrystal(seg(t, 21.4, 22.35));
      const alpha = pIn;
      const lift = lerp(28, 0, pIn);
      const logoSize = vertical ? 220 : 186;
      const cy = vertical ? h * 0.40 : h * 0.365;

      drawGlassSquircle(w / 2, cy + lift, logoSize, logoSize * 0.24, alpha, seg(t, 21.9, 23.3));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = `700 ${vertical ? 128 : 132}px ${dispFont}`;
      const wg = ctx.createLinearGradient(w / 2 - 200, cy + 120, w / 2 + 200, cy + 260);
      wg.addColorStop(0, '#ffffff');
      wg.addColorStop(1, '#b8becb');
      ctx.fillStyle = wg;
      ctx.fillText('Lossy', w / 2, cy + logoSize * 0.96 + lift);

      ctx.font = `300 ${vertical ? 36 : 32}px ${dispFont}`;
      ctx.fillStyle = '#b4b9c6';
      ctx.fillText(c.act7Sub, w / 2, cy + logoSize * 0.96 + (vertical ? 104 : 98) + lift);

      // Pill badge
      const pw = vertical ? 360 : 300;
      const ph = vertical ? 58 : 48;
      const py = cy + logoSize * 0.96 + (vertical ? 182 : 166) + lift;
      roundRectPath(ctx, (w - pw) / 2, py - ph / 2, pw, ph, 999);
      ctx.fillStyle = 'rgba(255,255,255,0.065)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = `500 ${vertical ? 23 : 19}px ${dispFont}`;
      ctx.fillStyle = '#f0f2f7';
      ctx.fillText(c.act7Pill, w / 2, py);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Timeline / UI Sync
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
    const idx = currentActIndex(state.t);
    actIndicatorEl.textContent = COPY[state.lang].acts[idx].label;
    iconPlay.classList.toggle('hidden', state.playing);
    iconPause.classList.toggle('hidden', !state.playing);
    iconSoundOn.classList.toggle('hidden', !state.soundOn);
    iconSoundOff.classList.toggle('hidden', state.soundOn);
    btnAudio.setAttribute('aria-pressed', String(state.soundOn));
  }

  function applyLocaleStrings() {
    const c = COPY[state.lang];
    document.documentElement.lang = state.lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (c[key]) el.textContent = c[key];
    });
    btnLangEs.classList.toggle('is-active', state.lang === 'es');
    btnLangEs.setAttribute('aria-pressed', String(state.lang === 'es'));
    btnLangEn.classList.toggle('is-active', state.lang === 'en');
    btnLangEn.setAttribute('aria-pressed', String(state.lang === 'en'));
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
      state.lastTriggeredAct = -1;
    }

    const idx = currentActIndex(state.t);
    if (idx !== state.lastTriggeredAct) {
      state.lastTriggeredAct = idx;
      audio.triggerAct(idx);
    }

    renderFrame(state.t);
    updateUI();
    requestAnimationFrame(tick);
  }

  function play() {
    if (state.playing) return;
    if (state.t >= DURATION - 0.05) {
      state.t = 0;
      state.lastTriggeredAct = -1;
    }
    audio.ensure();
    state.playing = true;
    state.lastFrameTs = 0;
    const idx = currentActIndex(state.t);
    state.lastTriggeredAct = idx;
    audio.triggerAct(idx);
    updateUI();
    requestAnimationFrame(tick);
  }

  function pause() {
    state.playing = false;
    state.lastFrameTs = 0;
    updateUI();
  }

  // ---------------------------------------------------------------------------
  // .webm Exporter (Canvas 60 fps + WebAudio mixed stream)
  // ---------------------------------------------------------------------------
  function exportWebm() {
    if (state.exporting) return;
    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      assetNoticeText.textContent = COPY[state.lang].exportUnsupported;
      assetNoticeEl.classList.remove('hidden');
      return;
    }

    state.exporting = true;
    btnExport.disabled = true;
    exportOverlay.classList.remove('hidden');
    exportStatusText.textContent = COPY[state.lang].exporting;
    exportPct.textContent = '0%';
    exportBarFill.style.width = '0%';

    // Restart cleanly at t = 0
    pause();
    state.t = 0;
    state.lastTriggeredAct = -1;
    renderFrame(0);

    const stream = canvas.captureStream(FPS);
    if (state.soundOn && audio.ensure() && audio.mediaDest) {
      for (const track of audio.mediaDest.stream.getAudioTracks()) {
        stream.addTrack(track);
      }
    }

    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    let recorder;
    try {
      recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 12_000_000 } : undefined);
    } catch (_) {
      state.exporting = false;
      btnExport.disabled = false;
      exportOverlay.classList.add('hidden');
      assetNoticeText.textContent = COPY[state.lang].exportUnsupported;
      assetNoticeEl.classList.remove('hidden');
      return;
    }

    const chunks = [];
    recorder.addEventListener('dataavailable', (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    });
    recorder.addEventListener('stop', () => {
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lossy-trailer-${state.lang}-${state.aspect.replace(':', 'x')}.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      state.exporting = false;
      btnExport.disabled = false;
      exportOverlay.classList.add('hidden');
      pause();
    });

    recorder.start(200);
    state.playing = true;
    state.lastFrameTs = 0;
    const startWall = performance.now();

    function pump() {
      const elapsed = (performance.now() - startWall) / 1000;
      state.t = Math.min(DURATION, elapsed);
      const idx = currentActIndex(state.t);
      if (idx !== state.lastTriggeredAct) {
        state.lastTriggeredAct = idx;
        audio.triggerAct(idx);
      }
      renderFrame(state.t);
      updateUI();
      const pct = Math.min(100, Math.round((state.t / DURATION) * 100));
      exportPct.textContent = `${pct}%`;
      exportBarFill.style.width = `${pct}%`;

      if (elapsed >= DURATION + 0.15) {
        recorder.stop();
        return;
      }
      requestAnimationFrame(pump);
    }
    requestAnimationFrame(pump);
  }

  // ---------------------------------------------------------------------------
  // Event Bindings (zero inline handlers)
  // ---------------------------------------------------------------------------
  btnPlay.addEventListener('click', () => (state.playing ? pause() : play()));
  btnRestart.addEventListener('click', () => {
    state.t = 0;
    state.lastTriggeredAct = -1;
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
    state.lastTriggeredAct = currentActIndex(state.t);
    renderFrame(state.t);
    updateUI();
  });

  btnAspect16.addEventListener('click', () => setAspect('16:9'));
  btnAspect9.addEventListener('click', () => setAspect('9:16'));
  btnLangEs.addEventListener('click', () => {
    state.lang = 'es';
    applyLocaleStrings();
    reloadAssets();
  });
  btnLangEn.addEventListener('click', () => {
    state.lang = 'en';
    applyLocaleStrings();
    reloadAssets();
  });

  btnToggleCaptures.addEventListener('click', () => {
    const open = capturesDrawer.classList.toggle('hidden') === false;
    btnToggleCaptures.setAttribute('aria-expanded', String(open));
  });

  btnResetCaptures.addEventListener('click', () => {
    for (const [k, url] of Object.entries(state.customUrls)) {
      if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
      const lbl = document.getElementById('state-' + k);
      if (lbl) lbl.textContent = 'HiDPI 2×';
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
    slotEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      slotEl.classList.add('is-dragover');
    });
    slotEl.addEventListener('dragleave', () => slotEl.classList.remove('is-dragover'));
    slotEl.addEventListener('drop', (e) => {
      e.preventDefault();
      slotEl.classList.remove('is-dragover');
      const slot = slotEl.getAttribute('data-slot');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) applyCustomFile(slot, file);
    });
  });

  btnExport.addEventListener('click', exportWebm);

  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      state.playing ? pause() : play();
    }
  });

  // Expose minimal deterministic debug hook for headless/QA scrubbing
  window.__LOSSY_TRAILER__ = {
    seek(t) {
      pause();
      state.t = Math.max(0, Math.min(DURATION, Number(t) || 0));
      renderFrame(state.t);
      updateUI();
      return { t: state.t, aspect: state.aspect, lang: state.lang, width: canvas.width, height: canvas.height };
    },
    setAspect(a) { setAspect(a); },
    setLang(l) { state.lang = l === 'en' ? 'en' : 'es'; applyLocaleStrings(); return reloadAssets(); }
  };

  // Boot (supports ?lang=en|es&aspect=16x9|9x16&t=seconds)
  const params = new URLSearchParams(window.location.search);
  const initLang = params.get('lang');
  const initAspect = params.get('aspect');
  const initT = Number(params.get('t'));
  if (initLang === 'en' || initLang === 'es') state.lang = initLang;
  if (initAspect === '9x16' || initAspect === '9:16') setAspect('9:16');
  if (Number.isFinite(initT) && initT > 0) state.t = Math.min(DURATION, initT);
  applyLocaleStrings();
  reloadAssets();
})();
