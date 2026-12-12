/* Tandem Volume · interaktive Bühne
   Zwei Displays, eine macOS-Lautstärkeanzeige, Tasten wie auf der Mac-Tastatur.
   Kein Framework, keine externen Ressourcen. */
(() => {
  'use strict';

  const stage = document.querySelector('[data-stage]');
  if (!stage) return;

  const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = reduceQuery.matches;

  const lang = document.documentElement.lang || 'de';
  const pct = new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 0 });
  const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  const txt = (name) => (touch && stage.dataset[name + 'Touch']) || stage.dataset[name] || '';

  const hud = stage.querySelector('[data-hud]');
  const status = document.querySelector('[data-status]');
  const modeButtons = [...document.querySelectorAll('[data-mode]')];
  const keyButtons = [...document.querySelectorAll('[data-key]')];
  const soundButton = document.querySelector('[data-sound]');
  const screens = [...stage.querySelectorAll('canvas[data-screen]')];

  const STEPS = 64; // 16 Stufen × 4 Viertelschritte
  const state = {
    mode: reduce ? 'with' : 'without',
    level: 24,
    muted: false,
    sound: false,
  };

  /* ───── Darstellung ───── */

  const vol = () => (state.muted ? 0 : state.level / STEPS);

  function render() {
    const on = state.mode === 'with';
    hud.dataset.state = !on ? 'off' : state.muted ? 'muted' : 'on';
    hud.style.setProperty('--level', on && !state.muted ? (state.level / STEPS).toFixed(4) : '0');
    stage.style.setProperty('--vol', vol().toFixed(3));
    stage.style.setProperty('--reach', vol().toFixed(3));
    modeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
    if (reduce) drawFrame(0);
  }

  function say(html) {
    if (status) status.innerHTML = html;
  }

  function sayLevel() {
    if (state.mode !== 'with') return say(txt('tWithout'));
    if (state.muted) return say(txt('tMuted'));
    say(txt('tLevel').replace('{p}', '<b>' + pct.format(state.level / STEPS) + '</b>'));
  }

  function bump() {
    if (reduce) return;
    hud.classList.remove('is-bump');
    void hud.offsetWidth;
    hud.classList.add('is-bump');
    pulse = 1;
  }

  /* ───── Logik wie in der App ───── */

  function step(dir, fine) {
    const q = 4;
    let l = state.level;
    if (fine) l += dir;
    else if (dir > 0) l = (Math.floor(l / q) + 1) * q;
    else l = (Math.ceil(l / q) - 1) * q;
    state.level = Math.max(0, Math.min(STEPS, l));
  }

  function act(action, opts = {}) {
    if (state.mode !== 'with') {
      // Ohne App: macOS zeigt nur den leeren, ausgegrauten Balken.
      bump();
      say(txt('tWithout'));
      pop();
      return;
    }
    if (opts.settings && action !== 'mute') {
      bump();
      say(txt('tSettings'));
      return;
    }
    if (action === 'mute') {
      state.muted = !state.muted;
    } else {
      state.muted = false;
      step(action === 'up' ? 1 : -1, opts.fine);
    }
    render();
    bump();
    sayLevel();
    pop();
  }

  function setMode(mode) {
    if (mode === 'with' && state.mode !== 'with' && !reduce) sweep = 0;
    state.mode = mode;
    if (mode === 'without') state.muted = false;
    render();
    bump();
    sayLevel();
  }

  /* ───── Tastenanzeige ───── */

  const keyFor = (action) => keyButtons.find((k) => k.dataset.key === action);
  function keyDown(action) { const k = keyFor(action); if (k) k.classList.add('is-down'); }
  function keyUp(action) { const k = keyFor(action); if (k) k.classList.remove('is-down'); }
  function tap(action) {
    keyDown(action);
    setTimeout(() => keyUp(action), 140);
  }

  /* ───── Vorführung beim Öffnen ───── */

  let introTimers = [];
  let introRunning = false;
  let introDone = false;

  function startIntro() {
    if (introDone || reduce) return;
    introDone = true;
    introRunning = true;
    const at = (ms, fn) => introTimers.push(setTimeout(fn, ms));
    say(txt('tWithout'));
    at(1800, () => { tap('up'); act('up'); });
    at(2400, () => { tap('up'); act('up'); });
    at(3700, () => setMode('with'));
    [4300, 4580, 4860, 5140].forEach((ms) => at(ms, () => { tap('up'); act('up'); }));
    at(6400, () => { introRunning = false; say(txt('tHint')); });
  }

  function stopIntro(switchOn) {
    if (!introRunning) return;
    introTimers.forEach(clearTimeout);
    introTimers = [];
    introRunning = false;
    if (switchOn && state.mode !== 'with') setMode('with');
  }

  /* ───── Eingaben ───── */

  let stageInView = false;

  const isTyping = (el) =>
    el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

  function actionForEvent(e) {
    switch (e.code || e.key) {
      case 'F12': return 'up';
      case 'F11': return 'down';
      case 'F10': return 'mute';
      case 'ArrowUp': return stageInView ? 'up' : null;
      case 'ArrowDown': return stageInView ? 'down' : null;
      case 'KeyM': return stageInView ? 'mute' : null;
    }
    switch (e.key) {
      case 'AudioVolumeUp': return 'up';
      case 'AudioVolumeDown': return 'down';
      case 'AudioVolumeMute': return 'mute';
    }
    return null;
  }

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || isTyping(e.target)) return;
    const action = actionForEvent(e);
    if (!action) return;
    e.preventDefault();
    keyDown(action);
    if (action === 'mute' && e.repeat) return;
    stopIntro(true);
    act(action, { fine: e.altKey && e.shiftKey, settings: e.altKey && !e.shiftKey });
  });

  document.addEventListener('keyup', (e) => {
    const action = actionForEvent(e);
    if (action) keyUp(action);
  });

  // Mausklick und Antippen: Halten wiederholt, wie in der App
  keyButtons.forEach((btn) => {
    const action = btn.dataset.key;
    let delay = 0;
    let repeat = 0;
    const stop = () => {
      clearTimeout(delay);
      clearInterval(repeat);
      btn.classList.remove('is-down');
    };
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      btn.setPointerCapture?.(e.pointerId);
      stopIntro(true);
      btn.classList.add('is-down');
      const opts = { fine: e.altKey && e.shiftKey, settings: e.altKey && !e.shiftKey };
      act(action, opts);
      if (action === 'mute') return;
      delay = setTimeout(() => {
        repeat = setInterval(() => act(action, opts), 75);
      }, 420);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => btn.addEventListener(t, stop));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    // Tastatur (Eingabe/Leertaste auf dem fokussierten Knopf)
    btn.addEventListener('click', (e) => {
      if (e.detail !== 0) return;
      stopIntro(true);
      tap(action);
      act(action, {});
    });
  });

  modeButtons.forEach((b) =>
    b.addEventListener('click', () => {
      stopIntro(false);
      setMode(b.dataset.mode);
    })
  );

  /* ───── Rückmeldeton (nur auf Wunsch) ───── */

  let audio = null;
  function pop() {
    if (!state.sound || !audio) return;
    const v = vol();
    if (v <= 0) return;
    const t0 = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, t0);
    osc.frequency.exponentialRampToValueAtTime(420, t0 + 0.07);
    const peak = 0.32 * Math.pow(v, 1.6);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
    osc.connect(gain).connect(audio.destination);
    osc.start(t0);
    osc.stop(t0 + 0.13);
  }
  soundButton?.addEventListener('click', () => {
    state.sound = !state.sound;
    soundButton.setAttribute('aria-pressed', String(state.sound));
    if (state.sound) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audio = audio || new Ctx();
      audio.resume?.();
      pop();
    }
  });

  /* ───── Bildschirme: eine Schallwelle über beide Displays ───── */

  const ctxs = screens.map((c) => c.getContext('2d'));
  const sizes = screens.map(() => ({ w: 0, h: 0, dpr: 1 }));
  const GAP = 0.08; // Abstand zwischen den Displays in Bildschirmbreiten
  let amp = vol();
  let pulse = 0;
  let sweep = 2; // >1.2: keine Lichtbahn
  let boot = reduce ? 1 : 0; // Einschalten der Displays beim Laden
  let clock = 0;
  let last = 0;
  let raf = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    screens.forEach((c, i) => {
      const w = Math.max(1, Math.round(c.clientWidth * dpr));
      const h = Math.max(1, Math.round(c.clientHeight * dpr));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      sizes[i] = { w, h, dpr };
    });
    drawFrame(0);
  }

  const LINES = [
    { a: 1.0, ph: 0.0, sp: 1.0, w: 2.2, col: [214, 233, 255], al: 0.95 },
    { a: 0.82, ph: 1.7, sp: 1.25, w: 1.6, col: [120, 182, 255], al: 0.8 },
    { a: 0.64, ph: 3.1, sp: 0.8, w: 1.4, col: [92, 150, 255], al: 0.65 },
    { a: 0.48, ph: 4.4, sp: 1.6, w: 1.2, col: [140, 120, 255], al: 0.5 },
    { a: 0.3, ph: 5.6, sp: 2.1, w: 1.0, col: [90, 200, 250], al: 0.45 },
  ];

  function wave(u, t, k) {
    const L = LINES[k];
    return (
      Math.sin(u * 5.3 + t * 1.15 * L.sp + L.ph) * 0.55 +
      Math.sin(u * 11.7 - t * 1.9 * L.sp + L.ph * 1.3) * 0.3 +
      Math.sin(u * 23.0 + t * 2.7 + L.ph * 0.7) * 0.15
    );
  }

  function drawScreen(i, t) {
    const ctx = ctxs[i];
    const { w, h, dpr } = sizes[i];
    if (!ctx || !w) return;
    const muted = state.muted;

    // Hintergrund: dunkler Schreibtisch-Hintergrund
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgb(12,17,38)');
    bg.addColorStop(1, 'rgb(20,30,64)');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Leuchten hinter der Welle
    const glow = 0.1 + amp * 0.42 + pulse * 0.22;
    const gx = i === 0 ? w * 0.85 : w * 0.15;
    const rg = ctx.createRadialGradient(gx, h * 0.58, 0, gx, h * 0.58, w * 0.9);
    rg.addColorStop(0, 'rgba(70,130,255,' + glow.toFixed(3) + ')');
    rg.addColorStop(1, 'rgba(70,130,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    // Menüleiste
    ctx.fillStyle = 'rgba(235,240,255,0.07)';
    ctx.fillRect(0, 0, w, Math.round(h * 0.032));

    // Wellen (beim Einschalten von links nach rechts über beide Displays gezeichnet)
    ctx.save();
    if (boot < 1) {
      const e = 1 - Math.pow(1 - boot, 3);
      const edge = (e * (2 + GAP) - i * (1 + GAP)) * w;
      ctx.beginPath();
      ctx.rect(0, 0, Math.max(0, edge), h);
      ctx.clip();
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const mid = h * 0.58;
    const step = Math.max(2, Math.round(3 * dpr));
    const span = 2 + GAP;
    for (let k = LINES.length - 1; k >= 0; k--) {
      const L = LINES[k];
      const a = (amp * 0.92 + 0.015) * L.a * h * 0.34;
      ctx.beginPath();
      for (let x = 0; x <= w + step; x += step) {
        const u = i * (1 + GAP) + x / w;
        // Einhüllende über beide Displays: außen leiser, in der Mitte voll
        const env = 0.25 + 0.75 * Math.pow(Math.sin(Math.PI * (u / span)), 0.7);
        const y = mid + a * env * wave(u, t, k);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      const alpha = (muted ? 0.28 : L.al) * (0.55 + 0.45 * Math.min(1, amp * 2 + 0.2));
      ctx.strokeStyle = 'rgba(' + L.col.join(',') + ',' + (alpha * 0.22).toFixed(3) + ')';
      ctx.lineWidth = L.w * dpr * 5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(' + L.col.join(',') + ',' + alpha.toFixed(3) + ')';
      ctx.lineWidth = L.w * dpr;
      ctx.stroke();
    }
    ctx.restore();

    // Lichtbahn beim Einschalten: läuft einmal über beide Displays
    if (sweep < 1.2) {
      const cx = (sweep * (span + 0.6) - 0.3 - i * (1 + GAP)) * w;
      const bw = w * 0.35;
      const lg = ctx.createLinearGradient(cx - bw, 0, cx + bw, 0);
      lg.addColorStop(0, 'rgba(120,170,255,0)');
      lg.addColorStop(0.5, 'rgba(170,205,255,0.32)');
      lg.addColorStop(1, 'rgba(120,170,255,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'source-over';

    // Displays schalten sich ein: Schwarz blendet zum Bild über
    if (boot < 1) {
      const dark = Math.max(0, 1 - boot * 2.2);
      if (dark > 0) {
        ctx.fillStyle = 'rgba(4,6,12,' + dark.toFixed(3) + ')';
        ctx.fillRect(0, 0, w, h);
      }
    }
  }

  function drawFrame(dt) {
    const target = vol();
    if (reduce || dt === 0) amp = reduce ? target : amp;
    if (!reduce) amp += (target - amp) * (1 - Math.exp(-dt * 7));
    pulse *= Math.exp(-dt * 4.5);
    if (sweep < 1.2) sweep += dt * 0.9;
    if (boot < 1 && clock > 0.25) boot = Math.min(1, boot + dt * 0.75);
    screens.forEach((_, i) => drawScreen(i, clock));
  }

  function loop(now) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    clock += dt;
    drawFrame(dt);
    raf = requestAnimationFrame(loop);
  }

  function play() {
    if (raf || reduce || document.hidden || !stageInView) return;
    last = 0;
    raf = requestAnimationFrame(loop);
  }
  function pause() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);
  else window.addEventListener('resize', resize);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      ([entry]) => {
        stageInView = entry.isIntersecting && entry.intersectionRatio > 0.35;
        if (entry.isIntersecting) { play(); startIntro(); } else pause();
      },
      { threshold: [0, 0.35, 0.6] }
    ).observe(stage);
  } else {
    stageInView = true;
    play();
  }

  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));

  reduceQuery.addEventListener?.('change', (e) => {
    reduce = e.matches;
    if (reduce) { stopIntro(true); pause(); render(); } else play();
  });

  /* ───── Leichte Neigung zur Maus ───── */

  const room = stage.querySelector('.room');
  if (room && matchMedia('(pointer: fine)').matches) {
    let pending = 0;
    stage.closest('.hero')?.addEventListener('pointermove', (e) => {
      if (reduce || pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        const r = stage.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        stage.style.setProperty('--tilt-y', (nx * 5).toFixed(2) + 'deg');
        stage.style.setProperty('--tilt-x', (-ny * 3).toFixed(2) + 'deg');
      });
    });
  }

  /* ───── Feinabgleich-Vorführung ───── */

  const balance = document.querySelector('[data-balance]');
  if (balance) {
    const master = balance.querySelector('[data-master]');
    const rows = [...balance.querySelectorAll('[data-offset]')];
    const signed = new Intl.NumberFormat(lang, { signDisplay: 'exceptZero', maximumFractionDigits: 0 });
    const updateBalance = () => {
      const m = Number(master.value) / 100;
      const mo = balance.querySelector('[data-master-out]');
      if (mo) mo.textContent = pct.format(m);
      rows.forEach((input) => {
        const off = Number(input.value);
        const row = input.closest('.balance__row');
        const lvl = Math.max(0, Math.min(1, m * (1 + off / 100)));
        row.querySelector('i').style.setProperty('--lvl', lvl.toFixed(3));
        const out = row.querySelector('output');
        out.textContent = off === 0 ? '±0' : signed.format(off);
        input.setAttribute('aria-valuetext', out.textContent + ' %');
      });
    };
    balance.addEventListener('input', updateBalance);
    updateBalance();
  }

  /* ───── App-Store-Knopf kurz hervorheben, wenn der Abschluss erscheint ───── */

  const closing = document.querySelector('[data-closing]');
  const storeLink = document.querySelector('[data-appstore-link]');
  if (closing && storeLink && 'IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      storeLink.classList.add('is-nudge');
      io.disconnect();
    }, { threshold: 0.6 });
    io.observe(closing);
  }

  /* ───── Start ───── */

  render();
  if (reduce) say(txt('tHint'));
  else say(txt('tWithout'));
  resize();
})();
