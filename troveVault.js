/* CaseFlow Arcanum — Standalone Astral Trove Backup & State Restore (Part 1 of 4) */
(function (global) {
  'use strict';

  const STATE_KEY = typeof STORAGE_KEY !== 'undefined' ? STORAGE_KEY : 'caseflow_arcane_v4';
  const WP_KEY = typeof WALLPAPER_KEY !== 'undefined' ? WALLPAPER_KEY : 'caseflow_arcane_wp_v4';
  const SANCTUM_KEY = 'caseflow_arcanum_sanctum_v1';

  // Read live application state safely from global state or localStorage
  function getCurrentStateSnapshot() {
    if (typeof state !== 'undefined' && state && Array.isArray(state.tabs)) {
      return JSON.parse(JSON.stringify(state));
    }
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }

  // Export full workspace state, wallpaper, and Sanctum settings to a timestamped JSON file
  function exportTroveBackup() {
    const currentState = getCurrentStateSnapshot();
    if (!currentState) {
      showTroveToast('No active chronicle found to seal.', 'error');
      return;
    }

    let wallpaper = null;
    let sanctum = null;
    try { wallpaper = JSON.parse(localStorage.getItem(WP_KEY) || 'null'); } catch (e) {}
    try { sanctum = JSON.parse(localStorage.getItem(SANCTUM_KEY) || 'null'); } catch (e) {}

    const payload = {
      app: 'CaseFlow Arcanum',
      format: 'astral-trove-v1',
      exportedAt: new Date().toISOString(),
      state: currentState,
      wallpaper,
      sanctum
    };

    const stamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CaseFlow_Trove_${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    const totalCases = (currentState.tabs || []).reduce((acc, t) => acc + (t.cases ? t.cases.length : 0), 0);
    const totalQa = (currentState.tabs || []).reduce((acc, t) => acc + (t.qaAudits ? t.qaAudits.length : 0), 0);
    showTroveToast(`Trove Sealed: ${currentState.tabs.length} month(s), ${totalCases} cases, ${totalQa} QA monits.`, 'success');
  }
  // Normalize outcome strings to match arcane-core.js rules
  function cleanOutcome(val) {
    if (typeof normalizeOutcome === 'function') return normalizeOutcome(val);
    if (val === 'Bounty' || val === 'Doomed' || val === 'Void') return val;
    if (val === 'Yes' || val === 'Met') return 'Bounty';
    if (val === 'No' || val === 'Not Met') return 'Doomed';
    return 'Void';
  }

  // Merge incoming backup state into the current browser state without duplicating Case IDs
  function mergeTrovePayload(rawObj) {
    const incomingState = rawObj && rawObj.state && Array.isArray(rawObj.state.tabs)
      ? rawObj.state
      : (rawObj && Array.isArray(rawObj.tabs) ? rawObj : null);

    if (!incomingState || !Array.isArray(incomingState.tabs) || !incomingState.tabs.length) {
      throw new Error('Invalid Trove scroll format.');
    }

    const targetState = getCurrentStateSnapshot();
    if (!targetState) throw new Error('Workspace state unavailable.');

    let addedCases = 0;
    let updatedCases = 0;
    let addedQa = 0;
    let addedTabs = 0;

    incomingState.tabs.forEach(inTab => {
      if (!inTab || typeof inTab !== 'object') return;
      const inName = String(inTab.name || '').trim();
      const inStart = String(inTab.startDate || '').trim();

      // Match existing tab by ID first, or by Month Name + Start Date (handles post-wipe fresh months)
      let destTab = targetState.tabs.find(t => t.id === inTab.id);
      if (!destTab && inName) {
        destTab = targetState.tabs.find(t =>
          String(t.name || '').trim().toLowerCase() === inName.toLowerCase() &&
          (!inStart || !t.startDate || t.startDate === inStart)
        );
      }

      if (!destTab) {
        destTab = {
          id: inTab.id || ('tab-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6)),
          name: inName || 'Restored Chronicle',
          startDate: inStart,
          endDate: String(inTab.endDate || '').trim(),
          archived: Boolean(inTab.archived),
          cases: [],
          qaAudits: []
        };
        targetState.tabs.push(destTab);
        addedTabs++;
      } else {
        if (inStart && !destTab.startDate) destTab.startDate = inStart;
        if (inTab.endDate && !destTab.endDate) destTab.endDate = String(inTab.endDate).trim();
        if (inTab.archived === true) destTab.archived = true;
      }

      // Index existing cases by normalized Case ID
      const caseMap = new Map();
      destTab.cases.forEach((c, idx) => {
        const key = String(c.id || '').trim().toLowerCase();
        if (key) caseMap.set(key, idx);
      });

      const inCases = Array.isArray(inTab.cases) ? inTab.cases : [];
      // Iterate in reverse when prepending so original newest-first order is preserved
      for (let i = inCases.length - 1; i >= 0; i--) {
        const rawC = inCases[i];
        if (!rawC || !rawC.id) continue;
        const cleanId = String(rawC.id).trim();
        const key = cleanId.toLowerCase();
        const normalizedCase = {
          id: cleanId,
          client: String(rawC.client || '—').trim() || '—',
          aht: parseFloat(rawC.aht) || 0,
          csat: cleanOutcome(rawC.csat),
          crt: cleanOutcome(rawC.crt),
          rr: cleanOutcome(rawC.rr),
          remark: typeof rawC.remark === 'string' ? rawC.remark : ''
        };

        if (caseMap.has(key)) {
          const existingIdx = caseMap.get(key);
          const existing = destTab.cases[existingIdx];
          if (!normalizedCase.remark && existing.remark) {
            normalizedCase.remark = existing.remark;
          }
          destTab.cases[existingIdx] = normalizedCase;
          updatedCases++;
        } else {
          destTab.cases.unshift(normalizedCase);
          // Rebuild map indices after unshift
          caseMap.clear();
          destTab.cases.forEach((c, idx) => {
            const k = String(c.id || '').trim().toLowerCase();
            if (k) caseMap.set(k, idx);
          });
          addedCases++;
        }
      }

      // Deduplicate QA monits using Case ID + Auditor + Score signature
      const qaSignatures = new Set(
        destTab.qaAudits.map(q => `${String(q.id).trim().toLowerCase()}|${String(q.auditor).trim().toLowerCase()}|${parseFloat(q.score) || 0}`)
      );
      const inAudits = Array.isArray(inTab.qaAudits) ? inTab.qaAudits : [];
      for (let i = inAudits.length - 1; i >= 0; i--) {
        const rawQ = inAudits[i];
        if (!rawQ || !rawQ.id) continue;
        const cleanQ = {
          id: String(rawQ.id).trim(),
          auditor: String(rawQ.auditor || '—').trim() || '—',
          score: parseFloat(rawQ.score) || 0
        };
        const sig = `${cleanQ.id.toLowerCase()}|${cleanQ.auditor.toLowerCase()}|${cleanQ.score}`;
        if (!qaSignatures.has(sig)) {
          destTab.qaAudits.unshift(cleanQ);
          qaSignatures.add(sig);
          addedQa++;
        }
      }
    });

    // Restore KPI & panel layout ordering if valid
    if (Array.isArray(incomingState.kpiOrder) && incomingState.kpiOrder.length === 5) {
      targetState.kpiOrder = incomingState.kpiOrder.slice();
    }
    if (Array.isArray(incomingState.panelOrder) && incomingState.panelOrder.length === 2) {
      targetState.panelOrder = incomingState.panelOrder.slice();
    }
    if (typeof incomingState.archivesExpanded === 'boolean') {
      targetState.archivesExpanded = incomingState.archivesExpanded;
    }

    // Ensure an active non-archived tab is selected if available
    const activeNonArchived = targetState.tabs.find(t => !t.archived);
    if (activeNonArchived) {
      targetState.activeTabId = activeNonArchived.id;
    } else if (targetState.tabs.length) {
      targetState.activeTabId = targetState.tabs[0].id;
    }

    // Commit merged state back to global variable and localStorage
    if (typeof state !== 'undefined') {
      state = targetState;
    }
    localStorage.setItem(STATE_KEY, JSON.stringify(targetState));

    // Restore wallpaper and Sanctum audio/weather preferences if present
    if (rawObj && rawObj.wallpaper && rawObj.wallpaper.src) {
      try {
        localStorage.setItem(WP_KEY, JSON.stringify(rawObj.wallpaper));
        if (typeof applyWallpaper === 'function') {
          applyWallpaper(rawObj.wallpaper.src, Boolean(rawObj.wallpaper.isVideo));
        }
      } catch (e) {}
    }
    if (rawObj && rawObj.sanctum && typeof rawObj.sanctum === 'object') {
      try {
        localStorage.setItem(SANCTUM_KEY, JSON.stringify(rawObj.sanctum));
        window.dispatchEvent(new CustomEvent('arcanum:prefsChanged', { detail: { ...rawObj.sanctum } }));
      } catch (e) {}
    }

    // Reset pagination and trigger live UI re-render
    if (typeof casePage !== 'undefined') casePage = 0;
    if (typeof qaPage !== 'undefined') qaPage = 0;
    if (typeof editingCaseIdx !== 'undefined') editingCaseIdx = null;
    if (typeof editingQaIdx !== 'undefined') editingQaIdx = null;
    if (typeof expandedRemarkIdx !== 'undefined') expandedRemarkIdx = null;

    if (typeof render === 'function') render();
    if (typeof shiftArcaneRelic === 'function') shiftArcaneRelic();
    if (global.CaseFlowWeather && typeof global.CaseFlowWeather.refresh === 'function') {
      global.CaseFlowWeather.refresh();
    }

    showTroveToast(
      `Trove Unsealed: +${addedCases} new, ${updatedCases} merged, +${addedQa} QA${addedTabs ? `, +${addedTabs} archive(s)` : ''}.`,
      'success'
    );
  }
    // Inject self-contained CSS for the Celestial Astrolabe Trove Seal & Toast
  function injectTroveStyles() {
    if (document.getElementById('astralTroveStyles')) return;
    const style = document.createElement('style');
    style.id = 'astralTroveStyles';
    style.textContent = `
      .trove-backdrop {
        position: fixed;
        inset: 0;
        z-index: 96;
        background: radial-gradient(circle at 50% 50%, rgba(6, 24, 44, 0.84), rgba(2, 6, 16, 0.92));
        backdrop-filter: blur(11px);
        -webkit-backdrop-filter: blur(11px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
      .trove-backdrop.hidden { display: none !important; }
      .trove-astrolabe-wrap {
        position: relative;
        width: 460px;
        height: 460px;
        max-width: 94vw;
        max-height: 94vw;
        display: grid;
        place-items: center;
        animation: troveAscend 0.44s cubic-bezier(0.18, 1.18, 0.34, 1);
      }
      @keyframes troveAscend {
        from { opacity: 0; transform: scale(0.74) rotate(16deg); }
        to { opacity: 1; transform: scale(1) rotate(0deg); }
      }
      .trove-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        overflow: visible;
        pointer-events: none;
        filter:
          drop-shadow(0 0 24px rgba(52, 211, 153, 0.42))
          drop-shadow(0 0 42px rgba(56, 189, 248, 0.34));
      }
      .trove-orbit-cw { transform-origin: 225px 225px; animation: troveSpinCw 38s linear infinite; }
      .trove-orbit-ccw { transform-origin: 225px 225px; animation: troveSpinCcw 26s linear infinite; }
      .trove-orbit-fast { transform-origin: 225px 225px; animation: troveSpinCw 18s linear infinite; }
      .trove-halo-pulse { transform-origin: 225px 225px; animation: troveHalo 3.6s ease-in-out infinite; }
      @keyframes troveSpinCw { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      @keyframes troveSpinCcw { from { transform: rotate(360deg); } to { transform: rotate(0deg); } }
      @keyframes troveHalo {
        0%, 100% { transform: scale(0.97); opacity: 0.78; }
        50% { transform: scale(1.03); opacity: 1; }
      }
      .trove-core {
        position: relative;
        z-index: 2;
        width: 292px;
        height: 292px;
        max-width: 70vw;
        max-height: 70vw;
        border-radius: 50%;
        padding: 18px 22px;
        background:
          radial-gradient(circle at 50% 18%, rgba(52, 211, 153, 0.22), transparent 58%),
          radial-gradient(circle at 50% 85%, rgba(56, 189, 248, 0.18), transparent 55%),
          radial-gradient(circle, rgba(8, 17, 32, 0.96) 60%, rgba(10, 24, 44, 0.88) 100%);
        border: 1.5px solid rgba(52, 211, 153, 0.62);
        box-shadow:
          inset 0 0 32px rgba(56, 189, 248, 0.28),
          0 14px 40px rgba(0, 0, 0, 0.88);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 7px;
        text-align: center;
        transition: border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease;
      }
      .trove-core.drag-active {
        border-color: #fef08a;
        transform: scale(1.04);
        box-shadow:
          inset 0 0 42px rgba(52, 211, 153, 0.55),
          0 0 34px rgba(254, 240, 138, 0.65);
      }
      .trove-eyebrow {
        font-size: 9px;
        letter-spacing: 0.16em;
        color: #6ee7b7;
        font-weight: 800;
        text-transform: uppercase;
      }
      .trove-title {
        font-family: 'Cinzel', Georgia, serif;
        font-size: 16.5px;
        font-weight: 700;
        color: #fef08a;
        text-shadow: 0 0 14px rgba(52, 211, 153, 0.55);
        line-height: 1.15;
      }
      .trove-sub {
        font-size: 10px;
        line-height: 1.28;
        color: #bae6fd;
        max-width: 210px;
      }
      .trove-btn-stack {
        display: flex;
        flex-direction: column;
        gap: 6px;
        width: 100%;
        max-width: 198px;
        margin-top: 2px;
      }
      .trove-action-btn {
        width: 100%;
        padding: 6px 12px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.03em;
        cursor: pointer;
        border: 1px solid transparent;
      }
      .trove-btn-seal {
        background: linear-gradient(135deg, #34d399 0%, #059669 100%);
        color: #031b14;
        border-color: #a7f3d0;
        box-shadow: 0 4px 14px rgba(16, 185, 129, 0.4);
      }
      .trove-btn-seal:hover { filter: brightness(1.08); }
      .trove-btn-unseal {
        background: linear-gradient(135deg, #38bdf8 0%, #0284c7 100%);
        color: #041322;
        border-color: #bae6fd;
        box-shadow: 0 4px 14px rgba(56, 189, 248, 0.4);
      }
      .trove-btn-unseal:hover { filter: brightness(1.08); }
      .trove-btn-csv {
        background: rgba(15, 28, 48, 0.92);
        color: #e0f2fe;
        border-color: rgba(125, 211, 252, 0.45);
        box-shadow: 0 3px 10px rgba(0, 0, 0, 0.35);
      }
      .trove-btn-csv:hover {
        border-color: #fef08a;
        color: #fef08a;
      }
      .trove-close-btn {
        margin-top: 2px;
        padding: 4px 16px;
        border-radius: 999px;
        font-size: 10.5px;
        font-weight: 700;
        background: rgba(254, 240, 138, 0.14);
        color: #fef08a;
        border: 1px solid rgba(254, 240, 138, 0.45);
        cursor: pointer;
      }
      .trove-toast {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 120;
        max-width: 340px;
        padding: 10px 14px;
        border-radius: 11px;
        font-size: 12px;
        font-weight: 600;
        color: #f0fdf4;
        background: rgba(6, 28, 38, 0.94);
        border: 1px solid rgba(52, 211, 153, 0.65);
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.7), 0 0 18px rgba(52, 211, 153, 0.28);
        backdrop-filter: blur(10px);
        transition: opacity 0.28s ease, transform 0.28s ease;
      }
      .trove-toast.error {
        color: #fff1f2;
        background: rgba(45, 10, 22, 0.94);
        border-color: rgba(251, 113, 133, 0.72);
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.7), 0 0 18px rgba(244, 63, 94, 0.32);
      }
      .trove-toast.hidden {
        opacity: 0;
        transform: translateY(10px);
        pointer-events: none;
      }
    `;
    document.head.appendChild(style);
  }

  let toastTimer = null;
  function showTroveToast(msg, type) {
    injectTroveStyles();
    let toast = document.getElementById('astralTroveToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'astralTroveToast';
      toast.className = 'trove-toast hidden';
      document.body.appendChild(toast);
    }
    toast.textContent = `✦ ${msg}`;
    toast.classList.toggle('error', type === 'error');
    toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), 4800);
  }
  // Read a dropped or selected JSON Trove file and merge it
  function handleTroveFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        mergeTrovePayload(parsed);
        const modal = document.getElementById('astralTroveModal');
        if (modal) modal.classList.add('hidden');
      } catch (err) {
        showTroveToast('Unreadable Trove file. Please select a valid .json backup.', 'error');
      }
    };
    reader.onerror = () => showTroveToast('Failed to read the selected file.', 'error');
    reader.readAsText(file);
  }

  // Trigger the existing hidden #exportBtn so CSV export remains 100% intact
  function triggerCsvExport() {
    const legacyExportBtn = document.getElementById('exportBtn');
    if (legacyExportBtn) {
      legacyExportBtn.click();
      showTroveToast('Active month exported to CSV scroll.', 'success');
    }
  }

  // Build the Celestial Astrolabe Trove Seal modal
  function createTroveModal() {
    if (document.getElementById('astralTroveModal')) return;
    injectTroveStyles();

    const modal = document.createElement('div');
    modal.id = 'astralTroveModal';
    modal.className = 'trove-backdrop hidden';
    modal.innerHTML = `
      <div class="trove-astrolabe-wrap">
        <svg class="trove-svg" viewBox="0 0 450 450" aria-hidden="true">
          <defs>
            <path id="troveOuterArc" d="M 225,225 m -204,0 a 204,204 0 1,1 408,0 a 204,204 0 1,1 -408,0" />
            <path id="troveInnerArc" d="M 225,225 m -170,0 a 170,170 0 1,1 340,0 a 170,170 0 1,1 -340,0" />
          </defs>
          <g class="trove-orbit-cw">
            <circle cx="225" cy="225" r="216" fill="rgba(4, 12, 26, 0.8)" stroke="rgba(52, 211, 153, 0.82)" stroke-width="2" />
            <circle cx="225" cy="225" r="192" fill="none" stroke="rgba(254, 240, 138, 0.52)" stroke-width="1.2" stroke-dasharray="3 7" />
            <circle cx="225" cy="9" r="5" fill="#fef08a" />
            <circle cx="441" cy="225" r="4" fill="#34d399" />
            <circle cx="225" cy="441" r="5" fill="#38bdf8" />
            <circle cx="9" cy="225" r="4" fill="#6ee7b7" />
            <text fill="#a7f3d0" font-size="10.5" font-weight="700" letter-spacing="4.4">
              <textPath href="#troveOuterArc" startOffset="0%">✦ ASTRAL VAULT ✦ CHRONICLE KEEPER ✦ ETERNAL ARCHIVE ✦ </textPath>
            </text>
          </g>
          <g class="trove-orbit-ccw">
            <circle cx="225" cy="225" r="180" fill="none" stroke="rgba(56, 189, 248, 0.74)" stroke-width="1.6" />
            <rect x="98" y="98" width="254" height="254" fill="rgba(52, 211, 153, 0.04)" stroke="rgba(52, 211, 153, 0.42)" stroke-width="1.2" />
            <rect x="98" y="98" width="254" height="254" transform="rotate(45 225 225)" fill="rgba(56, 189, 248, 0.04)" stroke="rgba(254, 240, 138, 0.42)" stroke-width="1.2" />
            <text fill="#fde68a" font-size="9.5" font-weight="700" letter-spacing="3.5">
              <textPath href="#troveInnerArc" startOffset="0%">ᛟ ᛞ ᛜ ᛚ ᛗ ᛖ ᛒ ᛏ ᛊ ᛉ ᛈ ᛇ ᛃ ᛁ ᚾ ᚺ ᚹ ᚷ ᚲ ᚱ ᚨ ᚦ ᚢ ᚠ • </textPath>
            </text>
          </g>
          <g class="trove-orbit-fast">
            <circle cx="225" cy="225" r="156" fill="none" stroke="rgba(110, 231, 183, 0.48)" stroke-width="1.2" stroke-dasharray="14 8 3 8" />
          </g>
          <g class="trove-halo-pulse">
            <circle cx="225" cy="225" r="148" fill="none" stroke="rgba(254, 240, 138, 0.48)" stroke-width="1.4" />
          </g>
        </svg>

        <div id="troveDropCore" class="trove-core">
          <div class="trove-eyebrow">✦ CELESTIAL ASTROLABE ✦</div>
          <div class="trove-title">Astral Trove</div>
          <div class="trove-sub">Seal your realm state, drop a Trove file to merge by Case ID, or export CSV.</div>
          <div class="trove-btn-stack">
            <button type="button" id="troveExportBtn" class="trove-action-btn trove-btn-seal">⬇ Seal Trove (State)</button>
            <button type="button" id="troveImportBtn" class="trove-action-btn trove-btn-unseal">⬆ Unseal Trove (Merge)</button>
            <button type="button" id="troveCsvBtn" class="trove-action-btn trove-btn-csv">📄 Export CSV (Month)</button>
          </div>
          <input type="file" id="troveFileInput" accept=".json,application/json" style="display:none;" />
          <button type="button" id="troveCloseBtn" class="trove-close-btn">Close Vault</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const fileInput = document.getElementById('troveFileInput');
    const core = document.getElementById('troveDropCore');

    document.getElementById('troveExportBtn').addEventListener('click', exportTroveBackup);
    document.getElementById('troveImportBtn').addEventListener('click', () => fileInput.click());
    document.getElementById('troveCsvBtn').addEventListener('click', triggerCsvExport);
    fileInput.addEventListener('change', e => {
      if (e.target.files && e.target.files[0]) {
        handleTroveFile(e.target.files[0]);
        e.target.value = '';
      }
    });

    // Core drag-and-drop highlight & file drop
    ['dragenter', 'dragover'].forEach(evt => {
      core.addEventListener(evt, e => {
        e.preventDefault();
        e.stopPropagation();
        core.classList.add('drag-active');
      });
    });
    ['dragleave', 'drop'].forEach(evt => {
      core.addEventListener(evt, e => {
        e.preventDefault();
        e.stopPropagation();
        core.classList.remove('drag-active');
      });
    });
    core.addEventListener('drop', e => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files[0]) handleTroveFile(files[0]);
    });

    document.getElementById('troveCloseBtn').addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', e => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  }

  function openTroveModal() {
    createTroveModal();
    const modal = document.getElementById('astralTroveModal');
    if (modal) modal.classList.remove('hidden');
  }

  // Replace standalone Export CSV header button with ✦ Trove and bind page-wide JSON drop
  document.addEventListener('DOMContentLoaded', () => {
    createTroveModal();

    const headerActions = document.querySelector('.header-actions');
    const exportBtn = document.getElementById('exportBtn');
    if (exportBtn) {
      exportBtn.style.display = 'none';
    }
    if (headerActions && !document.getElementById('troveHeaderBtn')) {
      const troveBtn = document.createElement('button');
      troveBtn.type = 'button';
      troveBtn.id = 'troveHeaderBtn';
      troveBtn.className = 'btn-secondary';
      troveBtn.textContent = '✦ Trove';
      if (exportBtn) {
        headerActions.insertBefore(troveBtn, exportBtn);
      } else {
        headerActions.appendChild(troveBtn);
      }
      troveBtn.addEventListener('click', openTroveModal);
    }

    // Seamless drag-and-drop anywhere on the page for .json Trove backups
    window.addEventListener('dragover', e => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        e.preventDefault();
      }
    });
    window.addEventListener('drop', e => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (!files || !files.length) return;
      const file = files[0];
      if (/\.json$/i.test(file.name) || file.type === 'application/json') {
        e.preventDefault();
        handleTroveFile(file);
      }
    });

    if (global.CaseFlowModules && typeof global.CaseFlowModules.register === 'function') {
      global.CaseFlowModules.register('troveVault', {
        open: openTroveModal,
        exportBackup: exportTroveBackup,
        mergePayload: mergeTrovePayload
      });
    }
  });
})(window);
