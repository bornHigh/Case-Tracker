/* CaseFlow Arcanum — Standalone Dynamic Sounds & Arcane Sanctum Control Circle (Part 1 of 3) */
(function (global) {
  'use strict';

  // Storage key for sound and weather toggle preferences
  const PREFS_KEY = 'caseflow_arcanum_sanctum_v1';

  // Load saved audio and weather preferences, or fall back to defaults
  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        return {
          soundEnabled: saved.soundEnabled !== false,
          volume: typeof saved.volume === 'number' ? Math.min(1, Math.max(0, saved.volume)) : 0.75,
          weatherEnabled: saved.weatherEnabled !== false
        };
      }
    } catch (e) {}
    return { soundEnabled: true, volume: 0.75, weatherEnabled: true };
  }

  let prefs = loadPrefs();
  let audioCtx = null;

  // Save current preferences and notify any listening module (such as weather.js)
  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('arcanum:prefsChanged', { detail: { ...prefs } }));
  }

  // Create or resume the browser Web Audio context on user interaction
  function getAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  // Play a crisp, snappy cash-register "Ka-Ching" coin sound for positive CSAT (Bounty)
  function playCoinKaching() {
    if (!prefs.soundEnabled || prefs.volume <= 0) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    // Keep overall gain crisp and polite so it never booms like a gong
    master.gain.setValueAtTime(prefs.volume * 0.24, now);
    master.connect(ctx.destination);

    // 1. Short metallic "ka-" drawer/coin click (tiny burst of high-passed noise)
    const clickLen = Math.floor(ctx.sampleRate * 0.035);
    const clickBuf = ctx.createBuffer(1, clickLen, ctx.sampleRate);
    const clickData = clickBuf.getChannelData(0);
    for (let i = 0; i < clickLen; i++) {
      clickData[i] = (Math.random() * 2 - 1) * (1 - i / clickLen);
    }
    const clickSrc = ctx.createBufferSource();
    clickSrc.buffer = clickBuf;
    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = 'highpass';
    clickFilter.frequency.setValueAtTime(2400, now);
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.65, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    clickSrc.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(master);
    clickSrc.start(now);

    // 2. Crisp, bright "-ching!" coin harmonics (high sine bells, fast decay)
    const chimes = [
      { freq: 2217.46, start: 0.045, dur: 0.16, vol: 0.75 }, // C#7 sharp coin strike
      { freq: 2793.83, start: 0.055, dur: 0.22, vol: 0.85 }, // F7 bright shimmer
      { freq: 4434.92, start: 0.055, dur: 0.12, vol: 0.35 }  // High sparkle overtone
    ];

    chimes.forEach(c => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(c.freq, now + c.start);

      gain.gain.setValueAtTime(0.0001, now + c.start);
      gain.gain.exponentialRampToValueAtTime(c.vol, now + c.start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + c.start + c.dur);

      osc.connect(gain);
      gain.connect(master);
      osc.start(now + c.start);
      osc.stop(now + c.start + c.dur + 0.01);
    });
  }

  // Play a heavy, muted low iron thud for negative CSAT (Doomed)
  function playDoomedThud() {
    if (!prefs.soundEnabled || prefs.volume <= 0) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(prefs.volume * 0.6, now);
    master.connect(ctx.destination);

    // Deep pitch-dropping impact tone
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.36);

    // Low-pass filter so the thud sounds heavy and wooden/iron rather than harsh
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(1.0, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  // Play a realistic ripping parchment/page tear using rapid irregular fiber-snap micro-bursts
  function playPageTear() {
    if (!prefs.soundEnabled || prefs.volume <= 0) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 0.42;
    const sampleRate = ctx.sampleRate;
    const totalSamples = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
    const data = buffer.getChannelData(0);

    // Build irregular micro-snaps across the buffer to mimic individual paper fibers ripping
    let cursor = 0;
    while (cursor < totalSamples) {
      const progress = cursor / totalSamples;
      // Fiber snaps start slightly spaced out, accelerate mid-rip, and taper at the end
      const gapSamples = Math.floor(sampleRate * (0.003 + Math.random() * 0.009 * (1 - progress * 0.5)));
      const burstSamples = Math.floor(sampleRate * (0.002 + Math.random() * 0.004));
      const snapStrength = (0.35 + Math.random() * 0.65) * Math.sin(Math.min(1, progress * 1.15) * Math.PI);

      for (let j = 0; j < burstSamples && (cursor + j) < totalSamples; j++) {
        const decay = 1 - (j / burstSamples);
        data[cursor + j] = (Math.random() * 2 - 1) * snapStrength * decay;
      }
      cursor += gapSamples + burstSamples;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    // High-pass filter strips low rumble so only crisp paper fiber texture remains
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(1400, now);

    // Peaking filter emphasizes the dry papery midrange snap around 3.2 kHz
    const paperBody = ctx.createBiquadFilter();
    paperBody.type = 'peaking';
    paperBody.frequency.setValueAtTime(3200, now);
    paperBody.frequency.linearRampToValueAtTime(4600, now + duration);
    paperBody.Q.setValueAtTime(1.8, now);
    paperBody.gain.setValueAtTime(7, now);

    const master = ctx.createGain();
    master.gain.setValueAtTime(prefs.volume * 0.65, now);

    noise.connect(highpass);
    highpass.connect(paperBody);
    paperBody.connect(master);
    master.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  // Inject CSS styles for the large magical Arcane Control Circle modal
  function injectControlCircleStyles() {
    if (document.getElementById('arcanumSanctumStyles')) return;
    const style = document.createElement('style');
    style.id = 'arcanumSanctumStyles';
    style.textContent = `
      .sanctum-backdrop {
        position: fixed;
        inset: 0;
        z-index: 95;
        background: rgba(3, 5, 12, 0.82);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
      .sanctum-backdrop.hidden {
        display: none !important;
      }
      .sanctum-circle-wrap {
        position: relative;
        width: 430px;
        height: 430px;
        max-width: 94vw;
        max-height: 94vw;
        display: grid;
        place-items: center;
        animation: sanctumPortalOpen 0.38s cubic-bezier(0.22, 1.15, 0.36, 1);
      }
      @keyframes sanctumPortalOpen {
        from { opacity: 0; transform: scale(0.78) rotate(-14deg); }
        to { opacity: 1; transform: scale(1) rotate(0deg); }
      }
      .sanctum-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        overflow: visible;
        pointer-events: none;
        filter:
          drop-shadow(0 0 22px rgba(56, 189, 248, 0.45))
          drop-shadow(0 0 36px rgba(168, 85, 247, 0.36));
      }
      .sanctum-spin-cw {
        transform-origin: 215px 215px;
        animation: sanctumCw 34s linear infinite;
      }
      .sanctum-spin-ccw {
        transform-origin: 215px 215px;
        animation: sanctumCcw 24s linear infinite;
      }
      .sanctum-pulse {
        transform-origin: 215px 215px;
        animation: sanctumPulse 4s ease-in-out infinite;
      }
      @keyframes sanctumCw { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      @keyframes sanctumCcw { from { transform: rotate(360deg); } to { transform: rotate(0deg); } }
      @keyframes sanctumPulse {
        0%, 100% { transform: scale(0.98); opacity: 0.85; }
        50% { transform: scale(1.02); opacity: 1; }
      }
      .sanctum-core {
        position: relative;
        z-index: 2;
        width: 274px;
        height: 274px;
        max-width: 68vw;
        max-height: 68vw;
        border-radius: 50%;
        padding: 22px 20px;
        background:
          radial-gradient(circle at 50% 25%, rgba(56, 189, 248, 0.16), transparent 60%),
          radial-gradient(circle, rgba(11, 16, 30, 0.96) 62%, rgba(16, 22, 42, 0.86) 100%);
        border: 1.5px solid rgba(125, 211, 252, 0.55);
        box-shadow:
          inset 0 0 28px rgba(168, 85, 247, 0.32),
          0 12px 36px rgba(0, 0, 0, 0.85);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;
        text-align: center;
      }
      .sanctum-eyebrow {
        font-size: 9.5px;
        letter-spacing: 0.16em;
        color: #7dd3fc;
        font-weight: 800;
        text-transform: uppercase;
      }
      .sanctum-title {
        font-family: 'Cinzel', Georgia, serif;
        font-size: 16px;
        font-weight: 700;
        color: #fef08a;
        text-shadow: 0 0 12px rgba(251, 191, 36, 0.5);
        line-height: 1.15;
      }
      .sanctum-row {
        width: 100%;
        max-width: 214px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
        font-weight: 600;
        color: #f5f3eb;
      }
      .sanctum-toggle-btn {
        min-width: 72px;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.04em;
        border: 1px solid rgba(251, 191, 36, 0.45);
        background: rgba(30, 41, 59, 0.9);
        color: #94a3b8;
        cursor: pointer;
      }
      .sanctum-toggle-btn.active {
        background: linear-gradient(135deg, #38bdf8, #818cf8);
        color: #06101f;
        border-color: #e0f2fe;
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.55);
      }
      .sanctum-slider-box {
        width: 100%;
        max-width: 214px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .sanctum-slider-head {
        display: flex;
        justify-content: space-between;
        font-size: 11px;
        color: #cbd5e1;
      }
      .sanctum-slider {
        width: 100%;
        accent-color: #38bdf8;
        cursor: pointer;
        height: 5px;
      }
      .sanctum-close-btn {
        margin-top: 2px;
        padding: 5px 18px;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 700;
        background: rgba(251, 191, 36, 0.16);
        color: #fef08a;
        border: 1px solid rgba(251, 191, 36, 0.5);
        cursor: pointer;
      }
      .sanctum-close-btn:hover {
        background: rgba(251, 191, 36, 0.28);
      }
    `;
    document.head.appendChild(style);
  }
  // Build the large magical runic control circle modal in the DOM
  function createControlCircleModal() {
    if (document.getElementById('arcanumSanctumModal')) return;
    injectControlCircleStyles();

    const modal = document.createElement('div');
    modal.id = 'arcanumSanctumModal';
    modal.className = 'sanctum-backdrop hidden';
    modal.innerHTML = `
      <div class="sanctum-circle-wrap">
        <svg class="sanctum-svg" viewBox="0 0 430 430" aria-hidden="true">
          <defs>
            <path id="sanctumOuterPath" d="M 215,215 m -194,0 a 194,194 0 1,1 388,0 a 194,194 0 1,1 -388,0" />
            <path id="sanctumInnerPath" d="M 215,215 m -162,0 a 162,162 0 1,1 324,0 a 162,162 0 1,1 -324,0" />
          </defs>
          <g class="sanctum-spin-cw">
            <circle cx="215" cy="215" r="206" fill="rgba(7, 11, 22, 0.78)" stroke="rgba(56, 189, 248, 0.8)" stroke-width="2" />
            <circle cx="215" cy="215" r="182" fill="none" stroke="rgba(251, 191, 36, 0.55)" stroke-width="1.2" stroke-dasharray="5 6" />
            <text fill="#bae6fd" font-size="11.5" font-weight="700" letter-spacing="4.2">
              <textPath href="#sanctumOuterPath" startOffset="0%">ᛟ ᛞ ᛜ ᛚ ᛗ ᛖ ᛒ ᛏ ᛊ ᛉ ᛈ ᛇ ᛃ ᛁ ᚾ ᚺ ᚹ ᚷ ᚲ ᚱ ᚨ ᚦ ᚢ ᚠ • </textPath>
            </text>
          </g>
          <g class="sanctum-spin-ccw">
            <circle cx="215" cy="215" r="172" fill="none" stroke="rgba(192, 132, 252, 0.72)" stroke-width="1.5" />
            <polygon points="215,48 360,298 70,298" fill="rgba(56, 189, 248, 0.06)" stroke="rgba(125, 211, 252, 0.42)" stroke-width="1.2" />
            <polygon points="215,382 360,132 70,132" fill="rgba(168, 85, 247, 0.06)" stroke="rgba(251, 191, 36, 0.38)" stroke-width="1.2" />
            <text fill="#fde68a" font-size="9.6" font-weight="700" letter-spacing="3.2">
              <textPath href="#sanctumInnerPath" startOffset="0%">✦ AETHER &amp; ECHOES ✦ REALM SANCTUM ✦ ARCANE CONTROL </textPath>
            </text>
          </g>
          <g class="sanctum-pulse">
            <circle cx="215" cy="215" r="146" fill="none" stroke="rgba(251, 191, 36, 0.45)" stroke-width="1.4" />
          </g>
        </svg>

        <div class="sanctum-core">
          <div class="sanctum-eyebrow">✦ ARCANE SANCTUM ✦</div>
          <div class="sanctum-title">Aether &amp; Echoes</div>

          <div class="sanctum-row">
            <span>🔊 Arcane Sounds</span>
            <button type="button" id="sanctumSoundToggle" class="sanctum-toggle-btn"></button>
          </div>

          <div class="sanctum-slider-box">
            <div class="sanctum-slider-head">
              <span>Sound Volume</span>
              <span id="sanctumVolLabel">75%</span>
            </div>
            <input type="range" id="sanctumVolSlider" class="sanctum-slider" min="0" max="100" step="1" />
          </div>

          <div class="sanctum-row">
            <span>⛈️ Realm Weather</span>
            <button type="button" id="sanctumWeatherToggle" class="sanctum-toggle-btn"></button>
          </div>

          <button type="button" id="sanctumCloseBtn" class="sanctum-close-btn">Seal Circle</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const soundBtn = document.getElementById('sanctumSoundToggle');
    const weatherBtn = document.getElementById('sanctumWeatherToggle');
    const slider = document.getElementById('sanctumVolSlider');
    const volLabel = document.getElementById('sanctumVolLabel');
    const closeBtn = document.getElementById('sanctumCloseBtn');

    // Sync button labels and slider values with current preferences
    const syncUi = () => {
      soundBtn.textContent = prefs.soundEnabled ? 'ON' : 'OFF';
      soundBtn.classList.toggle('active', prefs.soundEnabled);
      weatherBtn.textContent = prefs.weatherEnabled ? 'ON' : 'OFF';
      weatherBtn.classList.toggle('active', prefs.weatherEnabled);
      const pct = Math.round(prefs.volume * 100);
      slider.value = String(pct);
      volLabel.textContent = `${pct}%`;
    };

    soundBtn.addEventListener('click', () => {
      prefs.soundEnabled = !prefs.soundEnabled;
      savePrefs();
      syncUi();
      if (prefs.soundEnabled) playCoinKaching();
    });

    weatherBtn.addEventListener('click', () => {
      prefs.weatherEnabled = !prefs.weatherEnabled;
      savePrefs();
      syncUi();
    });

    slider.addEventListener('input', () => {
      prefs.volume = Math.min(1, Math.max(0, Number(slider.value) / 100));
      volLabel.textContent = `${slider.value}%`;
      savePrefs();
    });

    slider.addEventListener('change', () => {
      if (prefs.soundEnabled) playCoinKaching();
    });

    closeBtn.addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', e => {
      if (e.target === modal) modal.classList.add('hidden');
    });

    syncUi();
  }

  // Open the Arcane Control Circle modal
  function openControlCircle() {
    createControlCircleModal();
    const modal = document.getElementById('arcanumSanctumModal');
    if (modal) modal.classList.remove('hidden');
  }

  // Attach listeners cleanly after DOM is ready without modifying existing scripts
  document.addEventListener('DOMContentLoaded', () => {
    createControlCircleModal();

    // 1. Secret trigger: three consecutive clicks on the star logo (.brand-logo)
    const starLogo = document.querySelector('.brand-logo');
    if (starLogo) {
      let clickCount = 0;
      let clickTimer = null;
      starLogo.style.cursor = 'pointer';
      starLogo.addEventListener('click', () => {
        clickCount += 1;
        clearTimeout(clickTimer);
        if (clickCount >= 3) {
          clickCount = 0;
          openControlCircle();
        } else {
          clickTimer = setTimeout(() => {
            clickCount = 0;
          }, 650);
        }
      });
    }

    // 2. Listen to #caseForm submission in capture phase (before e.target.reset() clears inputs)
    const caseForm = document.getElementById('caseForm');
    if (caseForm) {
      caseForm.addEventListener('submit', () => {
        const csatEl = document.getElementById('csatInput');
        const outcome = csatEl ? csatEl.value : '';
        if (outcome === 'Bounty') {
          playCoinKaching();
        } else if (outcome === 'Doomed') {
          playDoomedThud();
        }
      }, true);
    }

    // 3. Listen to #confirmBanishBtn click in capture phase for page-tearing sound
    const banishBtn = document.getElementById('confirmBanishBtn');
    if (banishBtn) {
      banishBtn.addEventListener('click', () => {
        playPageTear();
      }, true);
    }
  });

  // Expose safe read/control API for weather.js and optional extensions
  global.CaseFlowSounds = {
    getPrefs: () => ({ ...prefs }),
    openControlCircle,
    playCoinKaching,
    playDoomedThud,
    playPageTear
  };
})(window);
