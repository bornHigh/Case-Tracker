/* CaseFlow Arcanum — Standalone Dynamic Realm Weather Module (Part 1 of 3) */
(function (global) {
  'use strict';

  // Shared preference storage key matching dynamicSounds.js
  const PREFS_KEY = 'caseflow_arcanum_sanctum_v1';

  // Check whether Realm Weather is enabled in the Arcane Sanctum control circle
  function isWeatherEnabled() {
    if (global.CaseFlowSounds && typeof global.CaseFlowSounds.getPrefs === 'function') {
      return global.CaseFlowSounds.getPrefs().weatherEnabled !== false;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
      if (saved && typeof saved === 'object') return saved.weatherEnabled !== false;
    } catch (e) {}
    return true;
  }

  // Check reduced-motion preference so office PCs with disabled effects stay smooth
  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  // Active weather state ('sunny' | 'windy' | 'rainy' | 'blizzard' | 'thunderstorm')
  let weatherEnabled = isWeatherEnabled();
  let currentWeather = 'sunny';
  let lastWeather = '';
  let particles = [];
  let lightningFlash = 0;
  let lightningBolt = null;
  let canvas = null;
  let ctx = null;
  let rafId = null;
  
  // Ambient Web Audio state (starts on page click, stops immediately on window blur)
  let weatherAudioCtx = null;
  let ambientMasterGain = null;
  let activeAmbientType = '';
  let activeAmbientNodes = [];
  let pageFocused = document.hasFocus();
  let userUnlockedAudio = false;

  // Read sound toggle & volume from CaseFlowSounds or shared localStorage
  function getSoundSettings() {
    if (global.CaseFlowSounds && typeof global.CaseFlowSounds.getPrefs === 'function') {
      const p = global.CaseFlowSounds.getPrefs();
      return { enabled: p.soundEnabled !== false, volume: typeof p.volume === 'number' ? p.volume : 0.75 };
    }
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        return {
          enabled: saved.soundEnabled !== false,
          volume: typeof saved.volume === 'number' ? saved.volume : 0.75
        };
      }
    } catch (e) {}
    return { enabled: true, volume: 0.75 };
  }

  // Stop and clean up any currently running ambient weather loops
  function stopAmbientAudio() {
    activeAmbientNodes.forEach(node => {
      try { if (node.stop) node.stop(); } catch (e) {}
      try { if (node.disconnect) node.disconnect(); } catch (e) {}
    });
    activeAmbientNodes = [];
    activeAmbientType = '';
  }

   // Trigger a realistic multi-echo rolling thunderclap using deep Brownian rumble
  function playThunderRumble() {
    const snd = getSoundSettings();
    if (!weatherEnabled || !snd.enabled || snd.volume <= 0 || !pageFocused || !userUnlockedAudio) return;
    if (!weatherAudioCtx || weatherAudioCtx.state !== 'running') return;

    const now = weatherAudioCtx.currentTime;
    const dur = 3.2;
    const sr = weatherAudioCtx.sampleRate;
    const len = Math.floor(sr * dur);
    const buf = weatherAudioCtx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    // Build deep Brownian noise (integrated random walk) for authentic heavy thunder bass
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 3.2;
    }

    const src = weatherAudioCtx.createBufferSource();
    src.buffer = buf;

    // Low-pass filter keeps the rumble deep, chest-shaking, and free of static hiss
    const lowpass = weatherAudioCtx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(190, now);
    lowpass.frequency.exponentialRampToValueAtTime(62, now + dur);

    // Shape multi-peak rolling thunder swells (initial crack + 3 rolling echoes)
    const gain = weatherAudioCtx.createGain();
    const peak = snd.volume * 0.55;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(peak * 0.35, now + 0.35);
    gain.gain.linearRampToValueAtTime(peak * 0.72, now + 0.65);
    gain.gain.exponentialRampToValueAtTime(peak * 0.22, now + 1.15);
    gain.gain.linearRampToValueAtTime(peak * 0.45, now + 1.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(weatherAudioCtx.destination);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  // Build or switch soft background ambient sound matching the active weather type
  function syncAmbientAudio() {
    const snd = getSoundSettings();
    const shouldPlay = weatherEnabled && snd.enabled && snd.volume > 0 && pageFocused && userUnlockedAudio;

    if (!shouldPlay) {
      stopAmbientAudio();
      return;
    }

    if (!weatherAudioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      weatherAudioCtx = new Ctx();
    }
    if (weatherAudioCtx.state === 'suspended') {
      weatherAudioCtx.resume().catch(() => {});
    }

    // Keep ambient bed gentle (0.045 multiplier) so it never overpowers the UI or thunder
    const targetLevel = snd.volume * (currentWeather === 'rainy' || currentWeather === 'thunderstorm' ? 0.045 : 0.07);
    if (ambientMasterGain) {
      ambientMasterGain.gain.setTargetAtTime(targetLevel, weatherAudioCtx.currentTime, 0.1);
    }

    if (activeAmbientType === currentWeather && activeAmbientNodes.length) return;
    stopAmbientAudio();

    const ctxAudio = weatherAudioCtx;
    const master = ctxAudio.createGain();
    master.gain.setValueAtTime(targetLevel, ctxAudio.currentTime);
    master.connect(ctxAudio.destination);
    ambientMasterGain = master;
    activeAmbientType = currentWeather;

    // Create a 3-second warm pink-filtered noise buffer (much softer than raw white noise)
    const bufLen = ctxAudio.sampleRate * 3;
    const noiseBuf = ctxAudio.createBuffer(1, bufLen, ctxAudio.sampleRate);
    const out = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      out[i] = (b0 + b1 + b2 + white * 0.08) * 0.45;
    }

    const src = ctxAudio.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const filter = ctxAudio.createBiquadFilter();
    const lfo = ctxAudio.createOscillator();
    const lfoGain = ctxAudio.createGain();

    if (currentWeather === 'sunny') {
      // Very faint warm breeze
      filter.type = 'bandpass';
      filter.frequency.value = 380;
      filter.Q.value = 1.6;
      lfo.frequency.value = 0.16;
      lfoGain.gain.value = 90;
    } else if (currentWeather === 'windy') {
      // Soft sweeping wind gusts
      filter.type = 'bandpass';
      filter.frequency.value = 520;
      filter.Q.value = 3.0;
      lfo.frequency.value = 0.32;
      lfoGain.gain.value = 220;
    } else if (currentWeather === 'blizzard') {
      // Muffled wintry gale
      filter.type = 'bandpass';
      filter.frequency.value = 440;
      filter.Q.value = 3.8;
      lfo.frequency.value = 0.42;
      lfoGain.gain.value = 240;
    } else {
      // Gentle, warm rainfall patter without harsh high-frequency hiss
      filter.type = 'bandpass';
      filter.frequency.value = 920;
      filter.Q.value = 0.85;
      lfo.frequency.value = 0.18;
      lfoGain.gain.value = 140;
    }

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    src.connect(filter);
    filter.connect(master);

    src.start();
    lfo.start();
    activeAmbientNodes.push(src, lfo, filter, lfoGain, master);
  }

  // Pick a random item from an array, avoiding the previous value when alternatives exist
  function pickRandomDistinct(list, avoid) {
    if (!Array.isArray(list) || !list.length) return 'sunny';
    const filtered = list.filter(item => item !== avoid);
    const pool = filtered.length ? filtered : list;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /* Dynamically choose weather from randomized live metrics (never locked to AHT alone) */
  function evaluateRealmWeather() {
    const tab = typeof global.getActiveTab === 'function' ? global.getActiveTab() : null;
    const m = (tab && typeof global.computeMetrics === 'function') ? global.computeMetrics(tab) : null;

    // Default to pleasant sunny/windy rotation when no cases are logged yet
    if (!m || (!tab.cases.length && !tab.qaAudits.length)) {
      return pickRandomDistinct(['sunny', 'sunny', 'windy'], lastWeather);
    }

    // Catastrophic CSAT (<75% forfeiture) triggers severe storms
    if (m.forfeited) {
      return pickRandomDistinct(['thunderstorm', 'blizzard'], lastWeather);
    }

    // Score each active metric individually (0 = great, 1 = borderline/slipping, 2 = penalty/failing)
    const metricSignals = [];

    if (m.csatPct !== null) {
      if (m.csatPct < 89) metricSignals.push({ metric: 'csat', severity: 2 });
      else if (m.csatPct < 94) metricSignals.push({ metric: 'csat', severity: 1 });
      else metricSignals.push({ metric: 'csat', severity: 0 });
    }

    if (m.crtPct !== null) {
      if (m.crtPct < 94) metricSignals.push({ metric: 'crt', severity: 2 });
      else if (m.crtPct < 96) metricSignals.push({ metric: 'crt', severity: 1 });
      else metricSignals.push({ metric: 'crt', severity: 0 });
    }

    if (m.avgAht !== null) {
      if (m.avgAht > 32) metricSignals.push({ metric: 'aht', severity: 2 });
      else if (m.avgAht > 29.5) metricSignals.push({ metric: 'aht', severity: 1 });
      else metricSignals.push({ metric: 'aht', severity: 0 });
    }

    if (m.rrPct !== null) {
      if (m.rrPct < 84) metricSignals.push({ metric: 'rr', severity: 2 });
      else if (m.rrPct < 88) metricSignals.push({ metric: 'rr', severity: 1 });
      else metricSignals.push({ metric: 'rr', severity: 0 });
    }

    if (m.avgQual !== null) {
      if (m.avgQual < 90) metricSignals.push({ metric: 'sqs', severity: 2 });
      else if (m.avgQual < 93) metricSignals.push({ metric: 'sqs', severity: 1 });
      else metricSignals.push({ metric: 'sqs', severity: 0 });
    }

    if (!metricSignals.length) {
      return pickRandomDistinct(['sunny', 'windy'], lastWeather);
    }

    // Separate failing, slipping, and healthy metrics so a random active metric drives the sky
    const failing = metricSignals.filter(s => s.severity === 2);
    const slipping = metricSignals.filter(s => s.severity === 1);

    // Multiple failing metrics escalate into blizzard or thunderstorm
    if (failing.length >= 2) {
      return pickRandomDistinct(['blizzard', 'thunderstorm'], lastWeather);
    }

    // Single failing metric brings rainy, windy, or blizzard squalls
    if (failing.length === 1) {
      return pickRandomDistinct(['rainy', 'windy', 'blizzard'], lastWeather);
    }

    // Borderline metrics bring breezy/rainy weather
    if (slipping.length >= 1) {
      return pickRandomDistinct(['windy', 'rainy', 'sunny'], lastWeather);
    }

    // All logged metrics healthy: bright sunny realm with occasional gentle breeze
    return pickRandomDistinct(['sunny', 'sunny', 'windy'], lastWeather);
  }
  // Create or return the non-blocking full-screen transparent weather canvas
  function ensureWeatherCanvas() {
    if (canvas && canvas.isConnected) return canvas;
    canvas = document.createElement('canvas');
    canvas.id = 'arcanumWeatherCanvas';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      zIndex: '22',
      pointerEvents: 'none',
      background: 'transparent'
    });
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
    resizeCanvas();
    return canvas;
  }

  // Match canvas pixel resolution to the viewport
  function resizeCanvas() {
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  // Build particles tuned to the active weather type without obscuring UI readability
  function spawnParticlesForWeather(type) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    particles = [];
    lightningFlash = 0;
    lightningBolt = null;

    if (type === 'sunny') {
      // Warm floating golden dust/sun motes
      for (let i = 0; i < 34; i++) {
        particles.push({
          kind: 'mote',
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1.4 + Math.random() * 2.4,
          vx: -0.15 + Math.random() * 0.35,
          vy: -0.25 - Math.random() * 0.3,
          phase: Math.random() * Math.PI * 2
        });
      }
    } else if (type === 'windy') {
      // Sweeping air streaks and drifting autumn/arcane leaves
      for (let i = 0; i < 28; i++) {
        particles.push({
          kind: i % 3 === 0 ? 'leaf' : 'gust',
          x: Math.random() * w,
          y: Math.random() * h,
          len: 28 + Math.random() * 55,
          r: 3 + Math.random() * 3.5,
          vx: 4.5 + Math.random() * 5.5,
          vy: -0.6 + Math.random() * 1.4,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.08,
          alpha: 0.16 + Math.random() * 0.24
        });
      }
    } else if (type === 'rainy' || type === 'thunderstorm') {
      // Slanted rain streaks (denser during thunderstorms)
      const count = type === 'thunderstorm' ? 95 : 68;
      for (let i = 0; i < count; i++) {
        particles.push({
          kind: 'rain',
          x: Math.random() * (w + 200) - 100,
          y: Math.random() * h,
          len: 14 + Math.random() * 16,
          vx: type === 'thunderstorm' ? 3.2 : 1.8,
          vy: 11 + Math.random() * 6,
          alpha: 0.22 + Math.random() * 0.25
        });
      }
    } else if (type === 'blizzard') {
      // Swirling diagonal snow crystals and frost gusts
      for (let i = 0; i < 88; i++) {
        particles.push({
          kind: 'snow',
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1.5 + Math.random() * 3.2,
          vx: 2.8 + Math.random() * 3.8,
          vy: 2.2 + Math.random() * 3.4,
          wobble: Math.random() * Math.PI * 2,
          alpha: 0.35 + Math.random() * 0.45
        });
      }
    }
  }

  // Generate a realistic high-detail jagged lightning filament with fine sub-forks
  function createLightningBolt() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    let x = w * (0.18 + Math.random() * 0.64);
    let y = 0;
    const main = [{ x, y }];
    const branches = [];
    // Many tiny jagged steps create natural sharp kinks instead of straight stick segments
    const steps = 42 + Math.floor(Math.random() * 14);
    const totalDrop = h * (0.48 + Math.random() * 0.36);

    for (let i = 0; i < steps; i++) {
      x += (Math.random() - 0.5) * 18;
      y += (totalDrop / steps) * (0.55 + Math.random() * 0.9);
      main.push({ x, y });

      // Spawn 3 to 4 thin jagged side forks that taper off naturally
      if (i > 5 && i < steps - 6 && branches.length < 4 && Math.random() < 0.16) {
        let bx = x;
        let by = y;
        const dir = Math.random() < 0.5 ? -1 : 1;
        const fork = [{ x: bx, y: by }];
        const forkSteps = 10 + Math.floor(Math.random() * 8);
        for (let f = 0; f < forkSteps; f++) {
          bx += dir * (4 + Math.random() * 9) + (Math.random() - 0.5) * 10;
          by += (totalDrop / steps) * (0.5 + Math.random() * 0.7);
          fork.push({ x: bx, y: by });
        }
        branches.push(fork);
      }
    }
    return { main, branches, cloudX: main.x };
  }

  // Render a single frame of the active weather effect transparently over the UI
  function renderWeatherFrame() {
    if (!weatherEnabled || !canvas || !ctx || prefersReducedMotion()) {
      rafId = null;
      return;
    }

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle warm sunbeam glow in the top-right corner when Sunny
    if (currentWeather === 'sunny') {
      const sunGrad = ctx.createRadialGradient(w * 0.88, h * 0.08, 10, w * 0.88, h * 0.08, Math.max(w, h) * 0.48);
      sunGrad.addColorStop(0, 'rgba(254, 240, 138, 0.16)');
      sunGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.06)');
      sunGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // Occasional realistic sheet-lightning flash and tapered hairline bolt during Thunderstorm
    if (currentWeather === 'thunderstorm') {
      if (lightningFlash <= 0 && Math.random() < 0.0055) {
        lightningFlash = 1.0;
        lightningBolt = createLightningBolt();
        playThunderRumble();
      }
      if (lightningFlash > 0) {
        // Brief double-strobe flicker mimics real electrical discharge
        const flicker = (lightningFlash > 0.72 && lightningFlash < 0.84) ? 0.35 : 1.0;
        const alpha = Math.min(1, lightningFlash * flicker);

        // 1. Storm-cloud burst glow at the top of the sky
        const originX = (lightningBolt && lightningBolt.cloudX) ? lightningBolt.cloudX : w * 0.5;
        const cloudGlow = ctx.createRadialGradient(originX, 0, 10, originX, h * 0.12, Math.max(w, h) * 0.55);
        cloudGlow.addColorStop(0, `rgba(241, 245, 249, ${alpha * 0.34})`);
        cloudGlow.addColorStop(0.45, `rgba(199, 210, 254, ${alpha * 0.14})`);
        cloudGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = cloudGlow;
        ctx.fillRect(0, 0, w, h);

        // 2. Hairline side forks
        if (lightningBolt && lightningBolt.main && lightningBolt.main.length > 1) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          ctx.strokeStyle = `rgba(226, 232, 240, ${alpha * 0.65})`;
          ctx.shadowColor = 'rgba(199, 210, 254, 0.7)';
          ctx.shadowBlur = 8;
          ctx.lineWidth = 0.55;
          lightningBolt.branches.forEach(fork => {
            ctx.beginPath();
            ctx.moveTo(fork.x, fork.y);
            for (let j = 1; j < fork.length; j++) {
              ctx.lineTo(fork[j].x, fork[j].y);
            }
            ctx.stroke();
          });

          // 3. Tapered white-hot main filament (thicker at cloud, razor-thin at tip)
          const pts = lightningBolt.main;
          ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
          ctx.shadowColor = 'rgba(224, 231, 255, 0.9)';
          ctx.shadowBlur = 12;
          for (let i = 1; i < pts.length; i++) {
            const taper = 1 - (i / pts.length) * 0.75;
            ctx.lineWidth = Math.max(0.4, 1.55 * taper);
            ctx.beginPath();
            ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
            ctx.lineTo(pts[i].x, pts[i].y);
            ctx.stroke();
          }
          ctx.restore();
        }
        lightningFlash -= 0.085;
      }
    }

    // Update and draw each active weather particle
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      if (p.kind === 'mote') {
        p.phase += 0.025;
        p.x += p.vx + Math.sin(p.phase) * 0.18;
        p.y += p.vy;
        if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;

        const alpha = 0.22 + 0.22 * Math.sin(p.phase);
        ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'gust') {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x > w + p.len) { p.x = -p.len; p.y = Math.random() * h; }

        ctx.strokeStyle = `rgba(186, 230, 253, ${p.alpha})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.len, p.y + p.vy * 3);
        ctx.stroke();
      } else if (p.kind === 'leaf') {
        p.x += p.vx * 0.85;
        p.y += p.vy + Math.sin(p.angle) * 0.9;
        p.angle += p.spin;
        if (p.x > w + 20) { p.x = -20; p.y = Math.random() * h; }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.34)';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.6, p.r * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'rain') {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y > h + 20) { p.y = -20; p.x = Math.random() * (w + 200) - 100; }

        ctx.strokeStyle = `rgba(125, 211, 252, ${p.alpha})`;
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.vx * 1.4, p.y + p.len);
        ctx.stroke();
      } else if (p.kind === 'snow') {
        p.wobble += 0.04;
        p.x += p.vx + Math.sin(p.wobble) * 0.9;
        p.y += p.vy;
        if (p.y > h + 12) { p.y = -12; p.x = Math.random() * w; }
        if (p.x > w + 12) p.x = -12;

        ctx.fillStyle = `rgba(240, 249, 255, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    rafId = requestAnimationFrame(renderWeatherFrame);
  }

  // Re-evaluate metrics and switch weather smoothly without touching existing UI
  function refreshRealmWeather(forcedType) {
    weatherEnabled = isWeatherEnabled();
    ensureWeatherCanvas();

   if (!weatherEnabled || prefersReducedMotion()) {
 if (rafId) cancelAnimationFrame(rafId);
 rafId = null;
 if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
 stopAmbientAudio();
 return;
}
syncAmbientAudio();

    const nextType = forcedType || evaluateRealmWeather();
    if (nextType !== currentWeather || !particles.length) {
      lastWeather = currentWeather;
      currentWeather = nextType;
      spawnParticlesForWeather(currentWeather);
    }

    if (!rafId) {
      rafId = requestAnimationFrame(renderWeatherFrame);
    }
  }

  // Initialize weather overlay and listen for metric updates or Sanctum toggle changes
  document.addEventListener('DOMContentLoaded', () => {
    ensureWeatherCanvas();
    refreshRealmWeather();

    window.addEventListener('resize', resizeCanvas);

   // Start weather audio when the user clicks inside the page
document.addEventListener('pointerdown', () => {
 userUnlockedAudio = true;
 pageFocused = true;
 syncAmbientAudio();
}, true);

// Stop weather audio immediately when clicking outside the page or switching windows/tabs
window.addEventListener('blur', () => {
 pageFocused = false;
 stopAmbientAudio();
});
window.addEventListener('focus', () => {
 pageFocused = true;
 syncAmbientAudio();
});
document.addEventListener('visibilitychange', () => {
 pageFocused = !document.hidden && document.hasFocus();
 if (!pageFocused) stopAmbientAudio();
 else syncAmbientAudio();
});

// Sync immediately when Realm Weather, Arcane Sounds, or Volume changes in the Sanctum circle
window.addEventListener('arcanum:prefsChanged', e => {
 if (e && e.detail && typeof e.detail.weatherEnabled === 'boolean') {
   weatherEnabled = e.detail.weatherEnabled;
 } else {
   weatherEnabled = isWeatherEnabled();
 }
 refreshRealmWeather();
 syncAmbientAudio();
});

    // Re-evaluate weather dynamically whenever cases/monits/tabs change
    document.addEventListener('submit', () => setTimeout(() => refreshRealmWeather(), 60), true);
    document.addEventListener('click', e => {
      if (e.target && e.target.closest('button')) {
        setTimeout(() => refreshRealmWeather(), 80);
      }
    }, true);

    // Gentle periodic sky shift every 45 seconds so weather stays dynamic
    setInterval(() => {
      if (weatherEnabled) refreshRealmWeather();
    }, 45000);
  });

  // Expose safe read/preview API
  global.CaseFlowWeather = {
    getState: () => ({ enabled: weatherEnabled, current: currentWeather }),
    refresh: refreshRealmWeather
  };
})(window);
