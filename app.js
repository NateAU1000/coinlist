// app.js — CoinList Phase 1 (Complete 24-Point Upgrade)

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  const safeAttrs = attrs || {};
  for (const [k, v] of Object.entries(safeAttrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'svgMarkup') node.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'multiple' || k === 'muted' || k === 'playsInline') {
      node[k] = Boolean(v);
    } else if (k === 'value') {
      node.value = v;
    } else {
      node.setAttribute(k, String(v));
    }
  }
  const list = Array.isArray(children) ? children : (children ? [children] : []);
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }
  return node;
}

function imgEl(src, cls, fallbackSrc = '') {
  const node = el('img', { src: src || fallbackSrc || '', className: cls });
  if (fallbackSrc) {
    node.onerror = () => {
      if (node.src !== fallbackSrc) node.src = fallbackSrc;
    };
  }
  return node;
}

const APP_STATE = {

  topTab: 'add',
  navStack: [],
  scanMode: 'single',
  subjectType: 'coin',
  activeSlot: 'front',
  currentCapture: { front: '', back: '', extras: new Array() },
  rawCapture: { front: '', back: '', extras: new Array() },
  photoEditTargetUuid: '',
  batchQueue: [],
  noodleDenom: '50c',
  noodleResult: null,
  researchResult: null,
  researchSpecialDetails: '',
  cameraStream: null,
  torchOn: false,
  zoomLevel: 1.0,
  zoomCaps: { min: 1, max: 3 },

  colSearch: '',
  colShowPhotos: true,
  colSort: 'newest',
  colFilters: {
    status: 'unsold',
    countries: [],
    categories: [],
    metals: [],
    denominations: [],
    rarities: [],
    tags: [],
    batchId: ''
  },
  colFilterDrawerOpen: false,

  auSystem: 'Decimal',
  auShowPhotos: true,
  auGroupMode: 'denomination',
  auStatusFilter: 'all',
  auSort: 'default',
  auSearch: '',
  auSelectedDenoms: [],
  auSelectedYears: [],
  auFilters: { denominations: [], decades: [], rarities: [] },
  auFilterDrawerOpen: false,
  auAddMissingOpen: false,

  statsMode: 'coins',
  statsFilters: {
    status: 'unsold',
    countries: [],
    metals: [],
    categories: [],
    faceValueOnly: false
  },
  topLimit: 20,
  topTabMetric: 'total'
};

let _pendingColFilters = null;

function showToast(msg, duration = 3200) {
  const box = document.getElementById('toast');
  if (!box) return;
  box.textContent = msg;
  box.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => box.classList.add('hidden'), duration);
}

async function withScreenWakeLock(fn) {
  let sentinel = null;
  try {
    if (navigator.wakeLock && navigator.wakeLock.request) {
      sentinel = await navigator.wakeLock.request('screen');
    }
  } catch (_) {}
  try {
    return await fn();
  } finally {
    if (sentinel) {
      try { await sentinel.release(); } catch (_) {}
    }
  }
}

function attachTitleTapAndSearch(node, titleText) {
  let tapTimer = null;
  node.classList.add('cursor-pointer', 'select-none');
  node.title = 'Tap once to copy • Double-tap to Google search';
  node.addEventListener('click', (e) => {
    e.stopPropagation();
    if (tapTimer) {
      clearTimeout(tapTimer);
      tapTimer = null;
      const gHost = ['www', 'google', 'com'].join('.');
      window.open('https://' + gHost + '/search?q=' + encodeURIComponent(titleText), '_blank', 'noopener');
      return;
    }
    tapTimer = setTimeout(async () => {
      tapTimer = null;
      try {
        await navigator.clipboard.writeText(titleText);
      } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = titleText;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast('Copied "' + titleText + '" to clipboard');
    }, 260);
  });
  return node;
}
async function stopCameraStream(preserveZoom = false) {
  if (APP_STATE.cameraStream) {
    try {
      const track = APP_STATE.cameraStream.getVideoTracks()[0];
      if (track && APP_STATE.torchOn) {
        await track.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
      }
      APP_STATE.cameraStream.getTracks().forEach((t) => t.stop());
    } catch (_) {}
    APP_STATE.cameraStream = null;
  }
  APP_STATE.torchOn = false;
  if (!preserveZoom) APP_STATE.zoomLevel = 1.0;
}

document.addEventListener('visibilitychange', () => { if (document.hidden) stopCameraStream(false); });
window.addEventListener('pagehide', () => { stopCameraStream(false); });

async function syncCachedFxAndSpotGlobals() {
  window.LIVE_USD_TO_AUD = Number(await getSetting('usdToAudRate', 1.54)) || 1.54;
  window.LIVE_GOLD_SPOT_USD = Number(await getSetting('goldSpotUsdPerOz', 0)) || 0;
  window.LIVE_SILVER_SPOT_USD = Number(await getSetting('silverSpotUsdPerOz', 0)) || 0;
}

async function refreshLiveBullionAndFx() {
  const active = (await db.items.toArray()).filter((i) => !i.isSold && !i.isUnprocessed && i.category !== 'banknote');
  let totalGoldOz = 0;
  let totalSilverOz = 0;
  for (const it of active) {
    const oz = Number(it.fineWeightOz) || 0;
    const m = String(it.metal || '').toLowerCase();
    if (oz > 0 && (m.includes('gold') || m.includes('ducat') || m.includes('sovereign'))) totalGoldOz += oz;
    else if (oz > 0 && m.includes('silver')) totalSilverOz += oz;
  }
  const fx = await aiFetchLiveSpotAndFxUsd({ totalGoldOz, totalSilverOz });
  if (fx.usdToAudRate > 0) {
    window.LIVE_USD_TO_AUD = fx.usdToAudRate;
    await setSetting('usdToAudRate', fx.usdToAudRate);
  }
  if (fx.goldSpotUsdPerOz > 0) {
    window.LIVE_GOLD_SPOT_USD = fx.goldSpotUsdPerOz;
    await setSetting('goldSpotUsdPerOz', fx.goldSpotUsdPerOz);
  }
  if (fx.silverSpotUsdPerOz > 0) {
    window.LIVE_SILVER_SPOT_USD = fx.silverSpotUsdPerOz;
    await setSetting('silverSpotUsdPerOz', fx.silverSpotUsdPerOz);
  }
  const nowIso = new Date().toISOString();
  await setSetting('bullionUpdatedAt', nowIso);

  const allItems = await db.items.toArray();
  for (const it of allItems) {
    if (it.isUnprocessed || it.category === 'banknote') continue;
    const melt = computeItemBullionUsd(it);
    if (melt.bullionUsd > 0) {
      const nextVal = Math.max(Number(it.valueAud) || 0, melt.bullionUsd);
      await saveCollectionItem({
        ...it,
        goldBullionAud: melt.goldBullionUsd,
        silverBullionAud: melt.silverBullionUsd,
        bullionAud: melt.bullionUsd,
        valueAud: nextVal
      });
    }
  }
  return { totalGoldOz, totalSilverOz, updatedAt: nowIso };
}

function formatDateTime24(isoStr) {
  if (!isoStr) return 'Never';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return 'Never';
  const day = String(d.getDate()).padStart(2, '0');
  const mon = Array.of('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec').at(d.getMonth());
  const yr = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return day + ' ' + mon + ' ' + yr + ' ' + hh + ':' + mm;
}

async function updateHeaderStatus() {
  await syncCachedFxAndSpotGlobals();
  const onlinePill = document.getElementById('online-pill');
  if (onlinePill) {
    const isOnline = navigator.onLine;
    onlinePill.className = isOnline
      ? 'text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1'
      : 'text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1';
    onlinePill.replaceChildren(
      el('span', { className: 'w-1.5 h-1.5 rounded-full ' + (isOnline ? 'bg-emerald-500' : 'bg-amber-500') }),
      isOnline ? ' Online' : ' Offline'
    );
  }
  const syncPill = document.getElementById('sync-pill');
  if (syncPill) {
    const state = await getSetting('syncState', { mode: 'off' });
    const mode = state.mode || 'off';
    const styleMap = {
      minimal: { pill: 'bg-orange-50 text-orange-700 border-orange-200', dot: 'bg-orange-500' },
      partial: { pill: 'bg-amber-50 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
      full: { pill: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' }
    };
    const theme = styleMap[mode] || { pill: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' };
    syncPill.className = 'text-[11px] font-medium px-2 py-0.5 rounded-full border flex items-center gap-1 cursor-pointer ' + theme.pill;
    syncPill.replaceChildren(
      el('span', { className: 'w-1.5 h-1.5 rounded-full ' + theme.dot }),
      ' iCloud'
    );
  }
  const settingsBtn = document.getElementById('settings-btn');
  if (settingsBtn && typeof getActiveApiRoutingState === 'function') {
    const { isPaidDefault } = await getActiveApiRoutingState();
    settingsBtn.className = isPaidDefault
      ? 'p-1.5 rounded-full text-emerald-600 hover:bg-emerald-50 active:scale-95 transition'
      : 'p-1.5 rounded-full text-blue-600 hover:bg-blue-50 active:scale-95 transition';
    settingsBtn.title = isPaidDefault ? 'Settings (Paid API Active)' : 'Settings (Free API Active)';
  }
}

function updateScrollTopFab() {
  let fab = document.getElementById('scroll-top-fab');
  const isListTab = APP_STATE.navStack.length === 0 && (APP_STATE.topTab === 'collection' || APP_STATE.topTab === 'checklist');
  if (!isListTab || window.scrollY < 280) {
    if (fab) fab.classList.add('hidden');
    return;
  }
  if (!fab) {
    fab = el('button', {
      id: 'scroll-top-fab',
      ariaLabel: 'Scroll to top',
      className: 'fixed left-4 z-30 w-10 h-10 rounded-xl bg-slate-200/95 border border-slate-300 text-blue-600 shadow-md flex items-center justify-center active:scale-90 transition',
      style: 'bottom: calc(env(safe-area-inset-bottom) + 74px);',
      onclick: () => window.scrollTo({ top: 0, behavior: 'smooth' })
    }, Array.of(
      el('span', {
        svgMarkup: '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7"/></svg>'
      })
    ));
    document.body.appendChild(fab);
  }
  fab.classList.remove('hidden');
}


window.addEventListener('scroll', updateScrollTopFab, { passive: true });
window.addEventListener('online', updateHeaderStatus);
window.addEventListener('offline', updateHeaderStatus);

function navigateTop(tab) {
  const settingsModal = document.getElementById('settings-modal');
  if (settingsModal && !settingsModal.classList.contains('hidden')) {
    settingsModal.classList.add('hidden');
    settingsModal.replaceChildren();
  }
  if (APP_STATE.topTab === 'add' && tab !== 'add') stopCameraStream(false);
  APP_STATE.topTab = tab;
  APP_STATE.navStack = new Array();
  window.scrollTo(0, 0);
  renderApp();
}

function pushView(viewObj) {
  stopCameraStream(false);
  APP_STATE.navStack.push({ ...viewObj, savedScrollY: window.scrollY });
  window.scrollTo(0, 0);
  renderApp();
}

function popView() {
  const popped = APP_STATE.navStack.pop();
  const targetScroll = popped ? popped.savedScrollY : 0;
  renderApp().then(() => {
    requestAnimationFrame(() => window.scrollTo(0, targetScroll));
    if (popped && popped.screen === 'initDebug') openSettingsModal();
  });
}

function renderHeaderChrome() {
  const left = document.getElementById('header-left');
  if (!left) return;
  const topView = APP_STATE.navStack.length ? APP_STATE.navStack[APP_STATE.navStack.length - 1] : null;
  const isDebug = Boolean(topView && topView.screen === 'initDebug');
  if (APP_STATE.navStack.length > 0 && !isDebug) {
    left.replaceChildren(
      el('button', { className: 'flex items-center gap-1 text-blue-600 font-semibold text-sm py-1 pr-2 active:opacity-70', onclick: popView }, Array.of('‹ Back'))
    );
  } else {
    left.replaceChildren(
      el('span', { className: 'w-5 h-5 rounded-full bg-amber-400 border border-amber-500 inline-block shadow-inner' }),
      el('span', { className: 'font-bold text-lg tracking-tight text-slate-900', text: 'CoinList' })
    );
  }
  ['add', 'collection', 'checklist', 'stats'].forEach((t) => {
    const btn = document.getElementById('nav-' + t);
    if (!btn) return;
    btn.className = t === APP_STATE.topTab
      ? 'py-2 flex flex-col items-center gap-0.5 text-slate-900 font-semibold'
      : 'py-2 flex flex-col items-center gap-0.5 text-slate-400';
  });
}

async function applyLiveZoomLevel(level) {
  APP_STATE.zoomLevel = Math.min(APP_STATE.zoomCaps.max, Math.max(APP_STATE.zoomCaps.min, Number(level.toFixed(2))));
  const badge = document.getElementById('zoom-badge');
  if (badge) {
    badge.textContent = APP_STATE.zoomLevel.toFixed(1) + 'x';
    badge.classList.toggle('hidden', APP_STATE.zoomLevel <= 1.05);
  }
  const video = document.getElementById('live-video');
  if (APP_STATE.cameraStream) {
    const track = APP_STATE.cameraStream.getVideoTracks()[0];
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    if (caps.zoom) {
      await track.applyConstraints({ advanced: [{ zoom: APP_STATE.zoomLevel }] }).catch(() => {});
      if (video) video.style.transform = '';
      return;
    }
  }
  if (video) {
    video.style.transform = APP_STATE.zoomLevel > 1 ? 'scale(' + APP_STATE.zoomLevel + ')' : '';
  }
}
async function startLiveCamera() {
  const savedZoom = APP_STATE.zoomLevel || 1.0;
  await stopCameraStream(true);
  const video = document.getElementById('live-video');
  if (!video || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1920 } },
      audio: false
    });
    APP_STATE.cameraStream = stream;
    video.srcObject = stream;
    await video.play();
    const track = stream.getVideoTracks()[0];
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    if (caps.zoom) {
      APP_STATE.zoomCaps = { min: caps.zoom.min || 1, max: Math.min(caps.zoom.max || 4, 5) };
    }
    await applyLiveZoomLevel(savedZoom);
  } catch (err) {
    console.warn('Camera fallback:', err);
  }
}

async function toggleCameraTorch() {
  if (!APP_STATE.cameraStream) return showToast('Open live camera first to use torch.');
  const track = APP_STATE.cameraStream.getVideoTracks()[0];
  const caps = track.getCapabilities ? track.getCapabilities() : {};
  if (!caps.torch) return showToast('Safari restricts continuous torch on this iOS build — use native flash if needed.');
  APP_STATE.torchOn = !APP_STATE.torchOn;
  await track.applyConstraints({ advanced: [{ torch: APP_STATE.torchOn }] }).catch(() => { APP_STATE.torchOn = false; });
  const btn = document.getElementById('torch-btn');
  if (btn) {
    btn.className = APP_STATE.torchOn
      ? 'px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-400 text-slate-950 shadow'
      : 'px-2.5 py-1 rounded-full text-xs font-semibold bg-black/55 text-white border border-white/20';
    btn.textContent = APP_STATE.torchOn ? '🔦 Torch: On' : '🔦 Torch';
  }
}

async function captureCurrentFrame() {
  const video = document.getElementById('live-video');
  if (video && video.videoWidth > 0 && APP_STATE.cameraStream) {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    const track = APP_STATE.cameraStream.getVideoTracks()[0];
    const hasNativeZoom = track && track.getCapabilities && track.getCapabilities().zoom;
    if (!hasNativeZoom && APP_STATE.zoomLevel > 1.02) {
      const z = APP_STATE.zoomLevel;
      const sw = video.videoWidth / z;
      const sh = video.videoHeight / z;
      ctx.drawImage(video, (video.videoWidth - sw) / 2, (video.videoHeight - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
    } else {
      ctx.drawImage(video, 0, 0);
    }
    await handleCapturedRawImage(canvas.toDataURL('image/jpeg', 0.92));
  } else {
    const inp = document.getElementById('native-cam-input');
    if (inp) inp.click();
  }
}

async function handleCapturedRawImage(rawDataUrl) {
  if (APP_STATE.scanMode === 'noodling') {
    const cropped = await autoCropDataUrl(rawDataUrl, 'coin', 'coin');
    await runNoodlingEvaluation(cropped);
    return;
  }
  const shape = APP_STATE.subjectType === 'coin' ? 'coin' : 'rect';
  const tier = APP_STATE.subjectType === 'coin' ? 'coin' : 'banknote_or_set';
  const previewCropped = await autoCropDataUrl(rawDataUrl, shape, tier);

  if (APP_STATE.activeSlot === 'front') {
    APP_STATE.rawCapture.front = rawDataUrl;
    APP_STATE.currentCapture.front = previewCropped;
    APP_STATE.activeSlot = 'back';
  } else if (APP_STATE.activeSlot === 'back') {
    APP_STATE.rawCapture.back = rawDataUrl;
    APP_STATE.currentCapture.back = previewCropped;
    APP_STATE.activeSlot = 'extra_0';
  } else if (APP_STATE.activeSlot.startsWith('extra_')) {
    const idx = Number(APP_STATE.activeSlot.split('_').at(1));
    APP_STATE.rawCapture.extras[idx] = rawDataUrl;
    APP_STATE.currentCapture.extras[idx] = previewCropped;
    if (idx + 1 < 10) APP_STATE.activeSlot = 'extra_' + (idx + 1);
  }
  renderApp();
}

function setSelectedSlotImage(val, rawVal = val) {
  if (APP_STATE.activeSlot === 'front') { APP_STATE.currentCapture.front = val; APP_STATE.rawCapture.front = rawVal; }
  else if (APP_STATE.activeSlot === 'back') { APP_STATE.currentCapture.back = val; APP_STATE.rawCapture.back = rawVal; }
  else if (APP_STATE.activeSlot.startsWith('extra_')) {
    const idx = Number(APP_STATE.activeSlot.split('_').at(1));
    if (!isNaN(idx)) { APP_STATE.currentCapture.extras[idx] = val; APP_STATE.rawCapture.extras[idx] = rawVal; }
  }
}

function getSelectedSlotImage(preferRaw = false) {
  if (APP_STATE.activeSlot === 'front') return (preferRaw && APP_STATE.rawCapture.front) || APP_STATE.currentCapture.front;
  if (APP_STATE.activeSlot === 'back') return (preferRaw && APP_STATE.rawCapture.back) || APP_STATE.currentCapture.back;
  if (APP_STATE.activeSlot.startsWith('extra_')) {
    const idx = Number(APP_STATE.activeSlot.split('_').at(1));
    return (preferRaw && APP_STATE.rawCapture.extras[idx]) || APP_STATE.currentCapture.extras[idx] || '';
  }
  return '';
}

async function editActiveSlotCrop() {
  const fullResImg = getSelectedSlotImage(true);
  if (!fullResImg) return showToast('Capture or import a photo into this slot first.');
  const shape = APP_STATE.subjectType === 'coin' ? 'coin' : 'rect';
  const tier = APP_STATE.subjectType === 'coin' ? 'coin' : 'banknote_or_set';
  const updated = await openInteractiveCropper(fullResImg, shape, tier);
  if (!updated) return;
  setSelectedSlotImage(updated, fullResImg);
  renderApp();
}
async function buildItemFromAiScan(capture, subjectType, batchId = '', overrideHints = '', forcePaid = false) {
  const ai = await aiIdentifyItem({
    frontImage: capture.front,
    backImage: capture.back,
    extraImages: capture.extras,
    subjectType,
    overrideHints,
    forcePaid
  });

  const shape = ai.category === 'coin' || ai.category === 'trade_coin' ? 'coin' : 'rect';
  const tier = shape === 'coin' ? 'coin' : 'banknote_or_set';

  const rotatedFront = capture.front ? await rotateImageDataUrl(capture.front, ai.frontRotationDeg || 0, shape, tier) : '';
  const rotatedBack = capture.back ? await rotateImageDataUrl(capture.back, ai.backRotationDeg || 0, shape, tier) : '';

  const processedExtras = [];
  for (let i = 0; i < (capture.extras || []).length; i++) {
    const rawEx = capture.extras[i];
    if (!rawEx) continue;
    const exType = (ai.extraImageTypes && ai.extraImageTypes[i]) || 'coin_closeup';
    const exTier = exType === 'packaging' ? 'packaging' : exType === 'banknote_or_set' ? 'banknote_or_set' : 'coin';
    processedExtras.push(await autoCropDataUrl(rawEx, 'rect', exTier));
  }

    const parsedYear = parseInt(ai.year, 10) || 0;
  const isPreDecimal = (parsedYear > 0 && parsedYear < 1966) || /halfpenny|penny|threepence|sixpence|shilling|florin|crown|sovereign/i.test(ai.denomination || '');
  let catalogHit = null;

  if (ai.checklistKey && (ai.country || '').toLowerCase() === 'australia' && db.auChecklist) {
    catalogHit = await db.auChecklist.get(ai.checklistKey);
    if (!catalogHit) {
      await db.auChecklist.put({
        key: ai.checklistKey,
        system: isPreDecimal ? 'PreDecimal' : 'Decimal',
        denomination: ai.denomination,
        year: String(ai.year || ''),
        mintmark: ai.mintmark || 'None',
        label: ai.title,
        shortLabel: ai.title,
        entryType: ai.isCommemorative ? 'commemorative' : 'standard',
        isDistinctDesign: Boolean(ai.isCommemorative),
        priceAud: Number(ai.valueAud) || 2,
        uncPriceAud: Math.round((Number(ai.valueAud) || 2) * 2.5),
        image: rotatedFront || rotatedBack,
        updatedAt: new Date().toISOString()
      });
    }
  }

  const resolvedMintage = (catalogHit && catalogHit.mintage) ? catalogHit.mintage : (ai.mintage || '');
  const resolvedMetal = (catalogHit && catalogHit.composition && !catalogHit.composition.includes('/')) ? catalogHit.composition : (ai.metal || '');
  const fxRate = Number(window.LIVE_USD_TO_AUD) || 1.54;
  let resolvedFaceUsd = Number(ai.faceValueAud) || 0;
  if ((ai.category === 'banknote' || subjectType === 'rect') && String(ai.country || '').toLowerCase() === 'australia') {
    const faceMatch = String(ai.denomination || ai.title || '').match(/\$(1|2|5|10|20|50|100)\b/);
    if (faceMatch) resolvedFaceUsd = Number((Number(faceMatch.at(1)) / fxRate).toFixed(2));
  }

  const origSummary = [
    'Title: ' + (ai.title || 'Unidentified Item'),
    'Country: ' + (ai.country || 'Australia') + ' | Year: ' + (ai.year || 'N/A') + ' | Denom: ' + (ai.denomination || 'N/A'),
    'Grade: ' + (ai.grade || 'N/A') + ' | Metal: ' + (ai.metal || 'N/A') + ' (' + (Number(ai.fineWeightOz) || 0) + ' oz)',
    'Mintmark: ' + (ai.mintmark || 'None') + ' | Est. Value: ' + formatMoney(ai.valueAud),
    ai.notes ? 'AI Summary: ' + ai.notes : ''
  ].filter(Boolean).join('\n');

  return {
    batchId,
    isUnprocessed: false,
    needsRegrade: false,
    title: ai.title || 'Unidentified Item',
    category: ai.category || (shape === 'coin' ? 'coin' : 'banknote'),
    isCommemorative: Boolean(ai.isCommemorative),
    isProof: Boolean(ai.isProof),
    isCarded: ai.category === 'carded',
    isSetItem: ai.category === 'set',
    serialNumber: ai.serialNumber || '',
    signatures: ai.signatures || '',
    faceValueAud: resolvedFaceUsd,
    country: ai.country || 'Australia',
    denomination: ai.denomination || '',
    year: String(ai.year || ''),
    mintmark: ai.mintmark || 'Unknown',
    mintmarkVerified: Boolean(ai.mintmarkVerified),
    mintmarkGuide: ai.mintmarkGuide || null,
    mintage: resolvedMintage,
    rarity: ai.rarity || 'Common',
    grade: ai.grade || 'VF 20',
    metal: resolvedMetal,
    fineWeightOz: Number(ai.fineWeightOz) || 0,
    goldBullionAud: computeItemBullionUsd({ ...ai, metal: resolvedMetal }).goldBullionUsd,
    silverBullionAud: computeItemBullionUsd({ ...ai, metal: resolvedMetal }).silverBullionUsd,
    bullionAud: computeItemBullionUsd({ ...ai, metal: resolvedMetal }).bullionUsd,
    valueAud: Math.max(Number(ai.valueAud) || 0, computeItemBullionUsd({ ...ai, metal: resolvedMetal }).bullionUsd),
    checklistKey: ai.checklistKey || '',
    subItems: ai.subItems || new Array(),
    pendingErrors: ai.pendingErrors || new Array(),
    confirmedErrors: new Array(),
    dismissedErrors: new Array(),
    specialDetails: overrideHints || '',
    aiNotes: '',
    originalAiIdentification: origSummary,
    storageLocation: '',
    notes: ai.notes || '',
    frontImage: rotatedFront,
    backImage: rotatedBack,
    extraImages: processedExtras
  };
}

function renderAddScanView() {
  const isEditingItemPhotos = Boolean(APP_STATE.photoEditTargetUuid);
  const mode = isEditingItemPhotos ? 'single' : APP_STATE.scanMode;
  const isCoin = APP_STATE.subjectType === 'coin';
  const isNoodling = !isEditingItemPhotos && mode === 'noodling';

  const topBanner = isEditingItemPhotos
    ? el('div', { className: 'bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between' }, [
        el('span', { className: 'text-xs font-bold text-slate-900', text: '📸 Edit Item Photos (Existing Loaded)' }),
        el('span', { className: 'text-[11px] font-semibold text-blue-600', text: 'Tap Save Photos when done' })
      ])
    : el('div', { className: 'grid grid-cols-4 bg-white p-1 rounded-xl border border-slate-200 shadow-sm' },
        [{ id: 'single', label: 'Single' }, { id: 'batch', label: 'Batch' }, { id: 'noodling', label: 'Noodling' }, { id: 'research', label: 'Research' }].map((m) =>
          el('button', {
            className: 'py-1.5 rounded-lg text-xs font-semibold transition ' + (mode === m.id ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600'),
            text: m.label,
            onclick: () => { APP_STATE.scanMode = m.id; APP_STATE.noodleResult = null; APP_STATE.researchResult = null; renderApp(); }
          })
        )
      );

  const root = el('div', { className: 'space-y-3 pb-4' }, [topBanner]);

  if (isNoodling) {
    root.appendChild(
      el('div', { className: 'bg-white rounded-2xl border border-slate-200/90 p-2.5 shadow-sm flex items-center gap-2 overflow-x-auto no-scrollbar' }, [
        el('span', { className: 'text-[11px] font-semibold text-slate-600 shrink-0', text: 'Denomination:' }),
        ...['5c', '10c', '20c', '50c', '$1', '$2'].map((d) =>
          el('button', {
            className: 'px-3 py-1 rounded-full text-xs font-bold border shrink-0 transition ' + (APP_STATE.noodleDenom === d ? 'bg-slate-900 text-amber-300 border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200'),
            text: d,
            onclick: () => { APP_STATE.noodleDenom = d; APP_STATE.noodleResult = null; renderApp(); }
          })
        )
      ])
    );
  }
  const focusRing = el('div', { id: 'focus-ring', className: 'hidden absolute w-11 h-11 rounded-full border-2 border-amber-400 pointer-events-none' });
  const centerCross = el('div', { className: 'relative w-10 h-10 flex items-center justify-center pointer-events-none' }, [
    el('span', { className: 'absolute w-full h-[1px] bg-white/55' }),
    el('span', { className: 'absolute h-full w-[1px] bg-white/55' })
  ]);
  const guideBox = isCoin || isNoodling
    ? el('div', { className: 'w-56 h-56 rounded-full border-2 border-amber-400/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.38)] flex items-center justify-center' }, [centerCross])
    : el('div', { className: 'w-[84%] h-[62%] rounded-xl border-2 border-amber-400/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.38)] flex items-center justify-center' }, [centerCross]);
  const zoomBadge = el('span', {
    id: 'zoom-badge',
    className: (APP_STATE.zoomLevel > 1.05 ? '' : 'hidden ') + 'bg-black/60 backdrop-blur-sm rounded-full px-2.5 py-1 border border-white/15 text-amber-300 font-mono text-[11px] font-bold',
    text: APP_STATE.zoomLevel.toFixed(1) + 'x'
  });

  const centerPill = !isNoodling
    ? el('div', { className: 'flex bg-black/60 backdrop-blur-sm rounded-full p-0.5 border border-white/15 text-[11px]', onclick: (e) => e.stopPropagation() }, [
        el('button', { className: 'px-2.5 py-0.5 rounded-full font-semibold ' + (isCoin ? 'bg-amber-400 text-slate-950' : 'text-white'), text: '⭕ Coin', onclick: () => { APP_STATE.subjectType = 'coin'; renderApp(); } }),
        el('button', { className: 'px-2.5 py-0.5 rounded-full font-semibold ' + (!isCoin ? 'bg-amber-400 text-slate-950' : 'text-white'), text: '▭ Note/Set', onclick: () => { APP_STATE.subjectType = 'rect'; renderApp(); } })
      ])
    : el('span', { className: 'text-[11px] font-semibold bg-black/60 text-amber-300 px-2.5 py-1 rounded-full', text: 'Noodling ' + APP_STATE.noodleDenom });

  const torchBtn = el('button', {
    id: 'torch-btn',
    className: APP_STATE.torchOn ? 'px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-400 text-slate-950' : 'px-2.5 py-1 rounded-full text-xs font-semibold bg-black/55 text-white border border-white/20',
    text: APP_STATE.torchOn ? '🔦 Torch: On' : '🔦 Torch',
    onclick: (e) => { e.stopPropagation(); toggleCameraTorch(); }
  });

  let livePinchStartDist = 0;
  let livePinchStartZoom = 1.0;

  const viewfinder = el('div', {
    className: 'relative rounded-2xl overflow-hidden coin-well border border-slate-700 shadow-md aspect-square max-h-[330px] mx-auto w-full touch-none',
    ontouchstart: (e) => {
      if (e.touches.length === 2) {
        livePinchStartDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        livePinchStartZoom = APP_STATE.zoomLevel;
      }
    },
    ontouchmove: (e) => {
      if (e.touches.length === 2 && livePinchStartDist > 0) {
        e.preventDefault();
        const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        applyLiveZoomLevel(livePinchStartZoom * (dist / Math.max(10, livePinchStartDist)));
      }
    },
    ontouchend: () => { livePinchStartDist = 0; },
    onclick: (e) => {
      if (livePinchStartDist > 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      focusRing.style.left = (e.clientX - rect.left - 22) + 'px';
      focusRing.style.top = (e.clientY - rect.top - 22) + 'px';
      focusRing.classList.remove('hidden');
      clearTimeout(window._focusTimer);
      window._focusTimer = setTimeout(() => focusRing.classList.add('hidden'), 900);
    }
  }, [
    el('video', { id: 'live-video', playsInline: true, muted: true, className: 'w-full h-full object-cover origin-center transition-transform duration-75' }),
    focusRing,
    el('div', { className: 'absolute inset-0 pointer-events-none flex items-center justify-center' }, [guideBox]),
    el('div', { className: 'absolute top-3 inset-x-3 flex items-center justify-between' }, [zoomBadge, centerPill, torchBtn]),
    el('div', { className: 'absolute bottom-2.5 inset-x-0 text-center pointer-events-none' }, [
      el('span', { className: 'text-[11px] text-white/80 bg-black/45 px-2.5 py-0.5 rounded-full', text: 'Pinch to zoom • Tap to focus' })
    ])
  ]);
  root.appendChild(viewfinder);

  if (!isNoodling) {
    const slots = [
      { id: 'front', label: 'Obverse', img: APP_STATE.currentCapture.front },
      { id: 'back', label: 'Reverse', img: APP_STATE.currentCapture.back }
    ];
    for (let i = 0; i < 10; i++) slots.push({ id: 'extra_' + i, label: 'Extra ' + (i + 1), img: APP_STATE.currentCapture.extras[i] || '' });

    let lastSlotTapId = '';
    let lastSlotTapTime = 0;
    const slotStrip = el('div', { className: 'flex gap-2 overflow-x-auto no-scrollbar pb-0.5' },
      slots.map((s) => {
        const active = APP_STATE.activeSlot === s.id;
        return el('button', {
          className: 'shrink-0 w-[68px] p-1.5 rounded-xl border text-center transition ' + (active ? 'bg-amber-50/70 border-amber-400 ring-1 ring-amber-400' : 'bg-white border-slate-200'),
          ondblclick: () => {
            if (s.img) { APP_STATE.activeSlot = s.id; editActiveSlotCrop(); }
          },
          onclick: () => {
            const now = Date.now();
            if (s.img && lastSlotTapId === s.id && now - lastSlotTapTime < 320) {
              lastSlotTapId = '';
              APP_STATE.activeSlot = s.id;
              editActiveSlotCrop();
              return;
            }
            lastSlotTapId = s.id;
            lastSlotTapTime = now;
            APP_STATE.activeSlot = s.id;
            renderApp();
          }
        }, Array.of(
          el('div', { className: 'w-11 h-11 mx-auto coin-well ' + (isCoin ? 'rounded-full' : 'rounded-lg') + ' flex items-center justify-center overflow-hidden' }, Array.of(
            s.img ? el('img', { src: s.img, className: 'w-full h-full ' + (isCoin ? 'coin-circle' : 'object-cover') }) : el('span', { className: 'text-slate-400 text-sm', text: s.id.startsWith('extra') ? '+' : '○' })
          )),
          el('div', { className: 'text-[10px] font-medium mt-1 truncate ' + (active ? 'text-slate-900 font-semibold' : 'text-slate-500'), text: s.label })
        ));
      })
    );

    const hasAnyPhoto = Boolean(APP_STATE.currentCapture.front || APP_STATE.currentCapture.back || APP_STATE.currentCapture.extras.some(Boolean));
    root.appendChild(
      el('div', { className: 'bg-white rounded-2xl border border-slate-200/90 p-2.5 shadow-sm' }, [
        el('div', { className: 'flex items-center justify-between mb-1.5 px-0.5' }, [
          el('span', { className: 'text-[11px] font-semibold text-slate-600', text: 'Slots (Obverse, Reverse & 10 Extras)' }),
          el('div', { className: 'flex items-center gap-2.5' }, [
        getSelectedSlotImage() ? el('button', { className: 'text-[11px] font-semibold text-blue-600', text: '✂️ Crop', onclick: editActiveSlotCrop }) : null,
        getSelectedSlotImage() ? el('button', { className: 'text-[11px] font-semibold text-rose-600', text: '🗑️ Slot', onclick: () => { setSelectedSlotImage(''); renderApp(); } }) : null,
        hasAnyPhoto ? el('button', { className: 'text-[11px] font-semibold text-slate-500', text: 'Clear All', onclick: () => { APP_STATE.currentCapture = { front: '', back: '', extras: new Array() }; APP_STATE.rawCapture = { front: '', back: '', extras: new Array() }; APP_STATE.activeSlot = 'front'; renderApp(); } }) : null
          ])
        ]),
        slotStrip
      ])
    );
  }

  if (mode === 'batch') {
    root.appendChild(
      el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3 shadow-sm flex items-center justify-between gap-2' }, [
        el('div', {}, [
          el('div', { className: 'text-xs font-bold text-slate-900', text: 'Batch Queue: ' + APP_STATE.batchQueue.length + ' Item(s)' }),
          el('div', { className: 'text-[11px] text-slate-500', text: 'Snap sides, tap + Queue, then ✨ Batch AI below' })
        ]),
        el('button', { className: 'px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold shrink-0', text: '+ Queue', onclick: addCurrentToBatchQueue })
      ])
    );
  }
  if (isNoodling && APP_STATE.noodleResult) {
    const r = APP_STATE.noodleResult;
    const bannerMap = {
      NEEDED: { bg: 'bg-emerald-600', title: 'NEEDED • Missing from AU List' },
      POTENTIAL: { bg: 'bg-amber-500', title: 'CHECK VARIANT • Possible Mintmark / Error' },
      RARE: { bg: 'bg-purple-600', title: 'RARE / HIGH VALUE • Set Aside!' },
      UPGRADE: { bg: 'bg-blue-600', title: 'UPGRADE • Higher Grade Than Stock' },
      SKIP: { bg: 'bg-slate-600', title: 'SKIP • Already Owned' }
    };
    const b = bannerMap[r.flag] || bannerMap.SKIP;
    root.appendChild(
      el('div', { className: 'bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm' }, [
        el('div', { className: b.bg + ' text-white px-3.5 py-2 text-xs font-bold tracking-wide', text: b.title }),
        el('div', { className: 'p-3.5 flex items-center justify-between gap-3' }, [
          el('div', {}, [
            el('div', { className: 'font-bold text-sm text-slate-900', text: r.year + ' ' + APP_STATE.noodleDenom + ' • ' + r.design }),
            el('div', { className: 'text-xs text-slate-600 mt-0.5', text: r.reason }),
            el('div', { className: 'text-[11px] text-slate-500 mt-1', text: 'Est. Grade: ' + r.grade + ' • Stock Best: ' + r.bestOwnedGrade + ' • Est: ' + formatMoney(r.estimatedValueAud) })
          ]),
          el('button', { className: 'shrink-0 bg-slate-900 text-white text-xs font-semibold px-3 py-2 rounded-xl', text: 'Next Coin', onclick: () => { APP_STATE.noodleResult = null; renderApp(); } })
        ])
      ])
    );
  }

  if (mode === 'research' && APP_STATE.researchResult) {
    const res = APP_STATE.researchResult;
    const resTitleNode = attachTitleTapAndSearch(el('h3', { className: 'font-bold text-sm text-slate-900 mt-1', text: res.title }), res.title);
    const resSpecialInput = el('textarea', {
      rows: '2',
      placeholder: 'Correct denomination, metal, year, or notes...',
      className: 'w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500',
      text: APP_STATE.researchSpecialDetails || res.specialDetails || '',
      oninput: (e) => { APP_STATE.researchSpecialDetails = e.target.value; }
    });

    root.appendChild(
      el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-2.5' }, [
        el('div', { className: 'flex items-start justify-between gap-2' }, [
          el('div', { className: 'min-w-0 flex-1' }, [
            el('div', { className: 'flex items-center gap-1.5 flex-wrap' }, [
              el('span', { className: 'text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200', text: 'EVALUATION' }),
              res.metal ? el('span', { className: 'text-[10px] font-semibold px-2 py-0.5 rounded border ' + getMetalBadgeClass(res.metal), text: res.metal }) : null
            ]),
            resTitleNode,
            el('p', { className: 'text-xs text-slate-500 mt-0.5', text: res.country + ' • ' + res.year + ' • Mintage: ' + (res.mintage || 'N/A') })
          ]),
          el('div', { className: 'text-right shrink-0' }, [
            el('div', { className: 'text-base font-extrabold text-slate-900', text: formatMoney(res.valueAud) }),
            el('span', { className: 'inline-block text-[11px] font-bold px-2 py-0.5 rounded border ' + getGradeBadgeClass(res.grade), text: res.grade })
          ])
        ]),
        el('div', { className: 'grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100' }, [
          el('div', {}, ['Gold Melt: ', el('b', { text: formatMoney(res.goldBullionAud) })]),
          el('div', {}, ['Silver Melt: ', el('b', { text: formatMoney(res.silverBullionAud) })])
        ]),
        el('p', { className: 'text-xs text-slate-600', text: res.notes || '' }),
        el('div', { className: 'space-y-1.5 pt-1 border-t border-slate-100' }, [
          el('div', { className: 'flex items-center justify-between' }, [
            el('span', { className: 'text-[11px] font-semibold text-slate-600', text: 'Special Details' }),
            el('button', { className: 'text-[11px] font-bold text-blue-600 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg', text: '✨ Re-Evaluate', onclick: () => runResearchEvaluation(APP_STATE.researchSpecialDetails) })
          ]),
          resSpecialInput
        ]),
        el('div', { className: 'grid grid-cols-2 gap-2 pt-1' }, [
          el('button', { className: 'py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600', text: 'Clear', onclick: () => { APP_STATE.researchResult = null; APP_STATE.researchSpecialDetails = ''; APP_STATE.currentCapture = { front: '', back: '', extras: [] }; renderApp(); } }),
          el('button', {
            className: 'py-2 rounded-xl bg-slate-900 text-white text-xs font-bold',
            text: '+ Add to Collection',
            onclick: async () => {
              const saved = await saveCollectionItem({ ...APP_STATE.researchResult, specialDetails: APP_STATE.researchSpecialDetails });
              APP_STATE.researchResult = null; APP_STATE.researchSpecialDetails = ''; APP_STATE.currentCapture = { front: '', back: '', extras: [] };
              showToast('Added ' + saved.title + ' to Collection!');
              pushView({ screen: 'itemDetail', uuid: saved.uuid });
            }
          })
        ])
      ])
    );
  }

  const galleryInput = el('input', {
    type: 'file', accept: 'image/jpeg,image/png,image/webp,image/heic,image/heif', className: 'hidden',
    onchange: async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; const raw = await fileToDataUrl(f); e.target.value = ''; await handleCapturedRawImage(raw); }
  });
  const leftDeck = !isNoodling
    ? el('label', { className: 'flex flex-col items-center justify-center py-2.5 rounded-2xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer active:scale-95 transition shadow-sm' }, [el('span', { className: 'text-base', text: '🖼️' }), el('span', { text: 'Photos' }), galleryInput])
    : el('div');
  const shutterBtn = el('button', { className: 'mx-auto w-16 h-16 rounded-full bg-amber-100 border-4 border-amber-500 shadow-md flex items-center justify-center active:scale-90 transition', onclick: captureCurrentFrame }, [el('span', { className: 'w-11 h-11 rounded-full bg-white border border-amber-300' })]);
  const queuedCount = APP_STATE.batchQueue.length + (APP_STATE.currentCapture.front || APP_STATE.currentCapture.back ? 1 : 0);
  const actionLabel = isEditingItemPhotos ? '💾 Save Photos' : mode === 'single' ? '✨ AI Identify' : mode === 'batch' ? '✨ Batch AI (' + queuedCount + ')' : mode === 'research' ? '✨ Evaluate Coin' : '⚡ Quick Check';
  const actionHandler = isEditingItemPhotos ? saveEditedItemPhotosAndReturn : mode === 'single' ? runSingleAiIdentifyAndOpen : mode === 'batch' ? processBatchQueueWithAI : mode === 'research' ? () => runResearchEvaluation('') : captureCurrentFrame;
  const rightDeck = el('button', { className: 'flex flex-col items-center justify-center py-2.5 px-2 rounded-2xl ' + (isEditingItemPhotos ? 'bg-emerald-600' : 'bg-slate-900') + ' text-white text-xs font-bold active:scale-95 transition shadow-sm', text: actionLabel, onclick: actionHandler });
  const nativeCam = el('input', {
    id: 'native-cam-input', type: 'file', accept: 'image/*', capture: 'environment', className: 'hidden',
    onchange: async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; const raw = await fileToDataUrl(f); e.target.value = ''; await handleCapturedRawImage(raw); }
  });

  root.appendChild(el('div', { className: 'grid grid-cols-3 items-center gap-2 pt-1' }, [leftDeck, shutterBtn, rightDeck]));
  root.appendChild(nativeCam);
  return root;
}
async function saveUnprocessedCapture(cap, subjectType, batchId = '') {
  const shape = subjectType === 'coin' ? 'coin' : 'rect';
  return await saveCollectionItem({
    batchId,
    isUnprocessed: true,
    needsRegrade: true,
    title: 'Unprocessed ' + (shape === 'coin' ? 'Coin' : 'Note / Set'),
    category: shape === 'coin' ? 'coin' : 'banknote',
    country: 'Australia',
    denomination: '',
    year: '',
    mintmark: 'Unknown',
    grade: '',
    metal: '',
    valueAud: 0,
    bullionAud: 0,
    frontImage: cap.front || '',
    backImage: cap.back || '',
    extraImages: (cap.extras || []).filter(Boolean)
  });
}

async function runSingleAiIdentifyAndOpen() {
  const cap = APP_STATE.currentCapture;
  if (!cap.front && !cap.back) return showToast('Capture or import at least one side first.');
  try {
    showToast('Identifying, orienting & grading in AUD...', 10000);
    const itemData = await buildItemFromAiScan(cap, APP_STATE.subjectType);
    const saved = await saveCollectionItem(itemData);
    APP_STATE.currentCapture = { front: '', back: '', extras: new Array() };
    APP_STATE.rawCapture = { front: '', back: '', extras: new Array() };
    APP_STATE.activeSlot = 'front';
    showToast('Saved: ' + saved.title);
    pushView({ screen: 'itemDetail', uuid: saved.uuid });
  } catch (err) {
    const saved = await saveUnprocessedCapture(cap, APP_STATE.subjectType);
    APP_STATE.currentCapture = { front: '', back: '', extras: new Array() };
    APP_STATE.rawCapture = { front: '', back: '', extras: new Array() };
    APP_STATE.activeSlot = 'front';
    showToast('API limit/offline — saved to To Be Processed queue');
    pushView({ screen: 'itemDetail', uuid: saved.uuid });
  }
}

function addCurrentToBatchQueue() {
  const cap = APP_STATE.currentCapture;
  if (!cap.front && !cap.back) return showToast('Capture or import at least one side before queueing.');
  APP_STATE.batchQueue.push({ capture: { front: cap.front, back: cap.back, extras: cap.extras.slice() }, subjectType: APP_STATE.subjectType });
  APP_STATE.currentCapture = { front: '', back: '', extras: new Array() };
  APP_STATE.rawCapture = { front: '', back: '', extras: new Array() };
  APP_STATE.activeSlot = 'front';
  showToast('Added to batch (' + APP_STATE.batchQueue.length + ' queued)');
  renderApp();
}

async function processBatchQueueWithAI() {
  if (APP_STATE.currentCapture.front || APP_STATE.currentCapture.back) addCurrentToBatchQueue();
  if (!APP_STATE.batchQueue.length) return showToast('No items in batch queue yet.');
  beginApiCall();
  try {
    await withScreenWakeLock(async () => {
      const batchId = 'batch_' + Date.now();
      const queue = APP_STATE.batchQueue.slice();
      const forcePaid = queue.length > 20;
      APP_STATE.batchQueue = new Array();
      let processed = 0;
      let queuedOffline = 0;

      for (let i = 0; i < queue.length; i++) {
        if (i > 0) await sleepMs(1500);
        try {
          showToast('Batch AI processing ' + (i + 1) + ' of ' + queue.length + '...', 12000);
          const itemData = await buildItemFromAiScan(queue.at(i).capture, queue.at(i).subjectType, batchId, '', forcePaid);
          await saveCollectionItem(itemData);
          processed++;
        } catch (_) {
          await saveUnprocessedCapture(queue.at(i).capture, queue.at(i).subjectType, batchId);
          queuedOffline++;
        }
      }
      APP_STATE.colFilters = { status: 'unsold', countries: new Array(), categories: new Array(), metals: new Array(), denominations: new Array(), rarities: new Array(), tags: new Array(), batchId };
      showToast(queuedOffline ? 'Processed ' + processed + ' • ' + queuedOffline + ' saved to To Be Processed' : 'Added ' + processed + ' item(s) to Collection!');
      navigateTop('collection');
    });
  } finally {
    endApiCall();
  }
}

async function runNoodlingEvaluation(snapshot) {
  try {
    showToast('Checking ' + APP_STATE.noodleDenom + ' coin...', 6000);
    const ownedItems = await db.items.toArray();
    const catalogEntries = db.auChecklist ? await db.auChecklist.toArray() : AU_CATALOG;
    APP_STATE.noodleResult = await aiNoodleCheck({ snapshotImage: snapshot, denomination: APP_STATE.noodleDenom, ownedItems, catalogEntries });
    renderApp();
  } catch (err) {
    showToast(err.message || 'Noodling check failed.');
  }
}

async function runResearchEvaluation(overrideHints = '') {
  const cap = APP_STATE.currentCapture;
  if (!cap.front && !cap.back) return showToast('Capture or import a photo first.');
  try {
    showToast('Evaluating coin in AUD...', 8000);
    APP_STATE.researchResult = await buildItemFromAiScan(cap, APP_STATE.subjectType, '', overrideHints);
    renderApp();
  } catch (err) {
    showToast(err.message || 'Research evaluation failed.');
  }
}

function applyCollectionQuery(items, filters, search, sort) {
  let list = items.filter((i) => !i.isUnprocessed);
  if (filters.batchId) list = list.filter((i) => i.batchId === filters.batchId);
  if (filters.status === 'unsold') list = list.filter((i) => !i.isSold);
  else if (filters.status === 'sold') list = list.filter((i) => Boolean(i.isSold));
  if (filters.countries && filters.countries.length) list = list.filter((i) => filters.countries.includes(i.country));
  if (filters.categories && filters.categories.length) {
    list = list.filter((i) => filters.categories.some((c) => {
      if (c === 'proof') return Boolean(i.isProof);
      if (c === 'carded') return i.category === 'carded' || Boolean(i.isCarded);
      if (c === 'set') return i.category === 'set' || Boolean(i.isSetItem);
      return i.category === c;
    }));
  }
  if (filters.metals && filters.metals.length) {
    list = list.filter((i) => filters.metals.some((m) => {
      const low = (i.metal || '').toLowerCase();
      if (m === 'Other') return !low.includes('gold') && !low.includes('silver');
      return low.includes(m.toLowerCase());
    }));
  }
  if (filters.denominations && filters.denominations.length) list = list.filter((i) => filters.denominations.includes(i.denomination));
  if (filters.rarities && filters.rarities.length) {
    list = list.filter((i) => filters.rarities.some((r) => {
      if (r === 'Error') return (i.confirmedErrors && i.confirmedErrors.length > 0) || i.rarity === 'Key Date';
      return i.rarity === r;
    }));
  }
  if (filters.tags && filters.tags.length) {
    list = list.filter((i) => filters.tags.some((t) => (i.tags || []).some((itTag) => itTag.toLowerCase() === t.toLowerCase())));
  }

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    list = list.filter((i) =>
      [i.title, i.country, i.denomination, i.year, i.mintmark, i.metal, i.specialDetails, i.storageLocation, ...(i.tags || [])].filter(Boolean).some((f) => String(f).toLowerCase().includes(q))
    );
  }

  const rarityRank = { 'Key Date': 4, 'Rare': 3, 'Scarce': 2, 'Common': 1 };
  list.sort((a, b) => {
    switch (sort) {
      case 'value_desc': return (Number(b.valueAud) || 0) - (Number(a.valueAud) || 0);
      case 'value_asc': return (Number(a.valueAud) || 0) - (Number(b.valueAud) || 0);
      case 'year_asc': return (parseInt(a.year, 10) || 0) - (parseInt(b.year, 10) || 0);
      case 'year_desc': return (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0);
      case 'grade_desc': return (Number(b.gradeRank) || 0) - (Number(a.gradeRank) || 0);
      case 'rarity': return (rarityRank[b.rarity] || 0) - (rarityRank[a.rarity] || 0);
      default: return (b.createdAt || '').localeCompare(a.createdAt || '');
    }
  });
  return list;
}
function buildCollectionItemRowNode(item, showPhotos) {
  const thumb = resolveListThumbnail(item);
  const isCoin = item.category === 'coin' || item.category === 'trade_coin';
  const gradeBadge = item.grade
    ? el('span', { className: 'text-[10px] font-bold px-1.5 py-0.5 rounded border whitespace-nowrap ' + getGradeBadgeClass(item.grade), text: item.grade })
    : el('span', { className: 'text-[10px] text-slate-400', text: item.isUnprocessed ? 'Queue' : '—' });

  const shortMetal = (item.metal || '').split('(')[0].trim();
  const metalPill = item.isSold
    ? el('span', { className: 'text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap', text: 'Sold' })
    : shortMetal
    ? el('span', { className: 'text-[10px] font-semibold px-1.5 py-0.5 rounded border truncate max-w-[96px] ' + getMetalBadgeClass(item.metal), text: shortMetal })
    : null;

  if (!showPhotos) {
    return el(
      'div',
      {
        className: 'bg-white rounded-xl border border-slate-200/90 px-2.5 py-2.5 flex items-center gap-1.5 shadow-xs active:bg-slate-50 cursor-pointer',
        onclick: () => pushView({ screen: 'itemDetail', uuid: item.uuid })
      },
      [
        el('span', { className: 'font-semibold text-xs text-slate-900 truncate flex-1 min-w-0 pr-1', text: item.title }),
        el('div', { className: 'w-[48px] shrink-0 flex justify-end' }, [gradeBadge]),
        el('div', { className: 'w-[58px] shrink-0 flex justify-start overflow-hidden' }, [metalPill]),
        el('div', { className: 'w-[56px] shrink-0 flex items-center justify-end gap-0.5' }, [
          el('span', { className: 'font-bold text-xs text-slate-900', text: item.isUnprocessed ? '—' : formatMoney(item.valueAud) }),
          el('span', { className: 'text-slate-400 text-xs', text: '›' })
        ])
      ]
    );
  }

  const well = el(
    'div',
    { className: 'w-14 h-14 shrink-0 coin-well ' + (isCoin ? 'rounded-full' : 'rounded-xl') + ' flex items-center justify-center overflow-hidden' },
    Array.of(thumb ? el('img', { src: thumb, className: 'w-full h-full ' + (isCoin ? 'coin-circle' : 'object-cover') }) : el('span', { className: 'text-slate-400 text-xs', text: 'No Photo' }))
  );

  const mmBadge = item.mintmark && item.mintmark !== 'None' && item.mintmark !== 'Unknown'
    ? el('span', { className: 'text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap', text: 'MM: ' + item.mintmark })
    : null;

  return el(
    'div',
    {
      className: 'bg-white rounded-2xl border border-slate-200/90 p-2.5 flex items-center gap-3 shadow-xs active:bg-slate-50 cursor-pointer',
      onclick: () => pushView({ screen: 'itemDetail', uuid: item.uuid })
    },
    [
      well,
      el('div', { className: 'min-w-0 flex-1' }, [
        el('div', { className: 'font-bold text-sm text-slate-900 truncate', text: item.title }),
        el('div', { className: 'flex items-center gap-1.5 mt-1' }, [
          el('div', { className: 'w-[54px] shrink-0 flex justify-start' }, [gradeBadge]),
          el('div', { className: 'min-w-0 flex items-center gap-1 overflow-hidden' }, [metalPill, mmBadge])
        ]),
        el('div', { className: 'text-[11px] text-slate-500 mt-1 truncate', text: (item.country || '') + (item.mintage ? ' • Mintage: ' + item.mintage : '') })
      ]),
      el('div', { className: 'text-right shrink-0 flex items-center gap-1' }, [
        el('div', {}, [
          el('div', { className: 'font-extrabold text-sm text-slate-900', text: item.isUnprocessed ? 'Queue' : formatMoney(item.valueAud) }),
          !item.isUnprocessed && Number(item.bullionAud) > 0 ? el('div', { className: 'text-[10px] text-slate-400', text: 'Melt ' + formatMoney(item.bullionAud) }) : null
        ]),
        el('span', { className: 'text-slate-400 text-sm pl-0.5', text: '›' })
      ])
    ]
  );
}
async function renderCollectionView() {
  const allItems = await db.items.toArray();
  const unprocessedCount = allItems.filter((i) => i.isUnprocessed).length;
  const filtered = applyCollectionQuery(allItems, APP_STATE.colFilters, APP_STATE.colSearch, APP_STATE.colSort);
  const totalVal = filtered.reduce((acc, i) => acc + (Number(i.valueAud) || 0), 0);

  const activeFilterCount =
    (APP_STATE.colFilters.status !== 'unsold' ? 1 : 0) +
    APP_STATE.colFilters.countries.length +
    APP_STATE.colFilters.categories.length +
    APP_STATE.colFilters.metals.length +
    APP_STATE.colFilters.denominations.length +
    APP_STATE.colFilters.rarities.length +
    (APP_STATE.colFilters.tags || []).length +
    (APP_STATE.colFilters.batchId ? 1 : 0);

  const root = el('div', { className: 'space-y-2.5 pb-4' });

  if (unprocessedCount > 0) {
    root.appendChild(
      el(
        'div',
        {
          className: 'bg-blue-600 text-white rounded-2xl px-3.5 py-2.5 flex items-center justify-between shadow-xs cursor-pointer active:opacity-90',
          onclick: () => pushView({ screen: 'unprocessedQueue' })
        },
        [
          el('div', { className: 'flex items-center gap-2' }, [
            el('span', { className: 'text-sm', text: '⏳' }),
            el('div', {}, [
              el('div', { className: 'text-xs font-bold', text: 'To Be Processed (' + unprocessedCount + ')' }),
              el('div', { className: 'text-[10px] text-blue-100', text: 'Tap to review, add details, or run batch AI' })
            ])
          ]),
          el('span', { className: 'text-xs font-bold bg-white/20 px-2.5 py-1 rounded-lg', text: 'Open ›' })
        ]
      )
    );
  }

  let draftColSearch = APP_STATE.colSearch;
  const runColSearch = () => {
    APP_STATE.colSearch = draftColSearch;
    renderApp();
  };

  const searchInput = el('input', {
    type: 'text',
    value: draftColSearch,
    placeholder: 'Search coins, notes, years, mintmarks...',
    className: 'flex-1 bg-transparent pl-3 pr-1 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none',
    oninput: (e) => { draftColSearch = e.target.value; },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); runColSearch(); } }
  });

  root.appendChild(
    el('div', { className: 'flex items-center bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden focus-within:border-blue-500' }, [
      searchInput,
      draftColSearch
        ? el('button', {
            className: 'px-2 py-2 text-xs text-slate-400 hover:text-slate-700',
            text: '✕',
            onclick: () => { draftColSearch = ''; APP_STATE.colSearch = ''; renderApp(); }
          })
        : null,
      el('button', {
        className: 'px-3 py-2 bg-slate-100 border-l border-slate-200 text-xs font-semibold text-slate-700 active:bg-slate-200',
        text: '🔍',
        ariaLabel: 'Search',
        onclick: runColSearch
      })
    ])
  );

  const sortOptions = [
    { v: 'newest', l: 'Sort: Recent' },
    { v: 'value_desc', l: 'Value: High → Low' },
    { v: 'value_asc', l: 'Value: Low → High' },
    { v: 'year_asc', l: 'Year: Oldest' },
    { v: 'year_desc', l: 'Year: Newest' },
    { v: 'grade_desc', l: 'Grade: Highest' },
    { v: 'rarity', l: 'Rarity' }
  ];

  const sortSelect = el(
    'select',
    { className: 'bg-white border border-slate-200 rounded-xl px-2 py-1.5 text-xs font-medium text-slate-700', onchange: (e) => { APP_STATE.colSort = e.target.value; renderApp(); } },
    sortOptions.map((o) => el('option', { value: o.v, selected: APP_STATE.colSort === o.v, text: o.l }))
  );

  root.appendChild(
    el('div', { className: 'flex items-center justify-between gap-1.5' }, [
      el('button', {
        className: 'px-2.5 py-1.5 rounded-xl border text-xs font-semibold bg-white text-slate-800 border-slate-200 shadow-xs active:bg-slate-50',
        text: APP_STATE.colShowPhotos ? '☰ Compact' : '🖼️ Photos',
        onclick: () => { APP_STATE.colShowPhotos = !APP_STATE.colShowPhotos; renderApp(); }
      }),
      sortSelect,
      el('button', {
        className: 'px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800',
        text: 'Filters' + (activeFilterCount ? ' (' + activeFilterCount + ')' : ''),
        onclick: () => { APP_STATE.colFilterDrawerOpen = !APP_STATE.colFilterDrawerOpen; renderApp(); }
      }),
      activeFilterCount ? el('button', { className: 'text-xs font-semibold text-blue-600 px-1', text: 'Clear', onclick: clearColFilters }) : null
    ])
  );
  if (APP_STATE.colFilters.batchId) {
    root.appendChild(
      el('div', { className: 'bg-amber-50 border border-amber-200 text-amber-900 text-xs px-3 py-2 rounded-xl flex items-center justify-between' }, [
        el('span', { text: 'Showing newly added batch (' + filtered.length + ' items)' }),
        el('button', { className: 'font-bold underline', text: 'Show All', onclick: clearColFilters })
      ])
    );
  }

  if (APP_STATE.colFilterDrawerOpen) {
    const cf = APP_STATE.colFilters;
    const uniqueCountries = [...new Set(allItems.filter((i) => !i.isUnprocessed).map((i) => i.country).filter(Boolean))];
    const uniqueDenoms = [...new Set(allItems.filter((i) => !i.isUnprocessed).map((i) => i.denomination).filter(Boolean))];
    const categories = [
      { id: 'coin', label: 'Coins' },
      { id: 'carded', label: 'Carded' },
      { id: 'set', label: 'Sets' },
      { id: 'proof', label: 'Proof' },
      { id: 'trade_coin', label: 'Trade Coins' },
      { id: 'pnc', label: 'PNCs' },
      { id: 'banknote', label: 'Banknotes' }
    ];
    const metals = ['Gold', 'Silver', 'Other'];
    const rarities = ['Common', 'Scarce', 'Rare', 'Error'];
    const customTags = [...new Set(allItems.flatMap((i) => i.tags || []).filter((t) => !new Set('Proof,Carded,Set'.split(',')).has(t)))];

    const makeToggle = (group, val, label) => {
      const isOn = group === 'status' ? cf.status === val : (cf[group] || []).includes(val);
      return el('button', {
        className: 'px-2.5 py-1 rounded-lg text-xs font-medium border transition ' + (isOn ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200'),
        text: label,
        onclick: () => {
          if (group === 'status') cf.status = val;
          else {
            const arr = cf[group] || [];
            const idx = arr.indexOf(val);
            if (idx >= 0) arr.splice(idx, 1); else arr.push(val);
            cf[group] = arr;
          }
          renderApp();
        }
      });
    };

    const drawerChildren = [
      el('div', { className: 'grid grid-cols-3 items-center' }, [
        el('span', { className: 'font-bold text-xs text-slate-900 uppercase tracking-wider text-left', text: 'FILTERS' }),
        el('button', { className: 'text-xs font-semibold text-blue-600 text-center', text: 'Clear All', onclick: clearColFilters }),
        el('button', { className: 'text-xs font-bold text-rose-600 text-right', text: 'Close ✕', onclick: () => { APP_STATE.colFilterDrawerOpen = false; renderApp(); } })
      ]),
      el('div', {}, [el('div', { className: 'text-[11px] font-semibold text-slate-500 mb-1', text: 'Collection Status' }), el('div', { className: 'grid grid-cols-3 gap-1.5' }, [makeToggle('status', 'unsold', 'Unsold'), makeToggle('status', 'sold', 'Sold Only'), makeToggle('status', 'all', 'All')])]),
      el('div', {}, [el('div', { className: 'text-[11px] font-semibold text-slate-500 mb-1', text: 'Category' }), el('div', { className: 'flex flex-wrap gap-1.5' }, categories.map((c) => makeToggle('categories', c.id, c.label)))]),
      el('div', {}, [el('div', { className: 'text-[11px] font-semibold text-slate-500 mb-1', text: 'Metal / Bullion' }), el('div', { className: 'flex flex-wrap gap-1.5' }, metals.map((m) => makeToggle('metals', m, m)))])
    ];
    if (uniqueCountries.length) drawerChildren.push(el('div', {}, [el('div', { className: 'text-[11px] font-semibold text-slate-500 mb-1', text: 'Country' }), el('div', { className: 'flex flex-wrap gap-1.5' }, uniqueCountries.map((c) => makeToggle('countries', c, c)))]));
    if (uniqueDenoms.length) drawerChildren.push(el('div', {}, [el('div', { className: 'text-[11px] font-semibold text-slate-500 mb-1', text: 'Denomination' }), el('div', { className: 'flex flex-wrap gap-1.5' }, uniqueDenoms.map((d) => makeToggle('denominations', d, d)))]));
    drawerChildren.push(
      el('div', {}, [el('div', { className: 'text-[11px] font-semibold text-slate-500 mb-1', text: 'Rarity' }), el('div', { className: 'flex flex-wrap gap-1.5' }, rarities.map((r) => makeToggle('rarities', r, r)))])
    );
    if (customTags.length) {
      drawerChildren.push(
        el('div', {}, [el('div', { className: 'text-[11px] font-semibold text-slate-500 mb-1', text: 'Custom Tags' }), el('div', { className: 'flex flex-wrap gap-1.5' }, customTags.map((t) => makeToggle('tags', t, t)))])
      );
    }
    root.appendChild(el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-md space-y-2.5' }, drawerChildren));
  }

  root.appendChild(
    el('div', { className: 'flex items-center justify-between px-1 text-xs text-slate-500' }, [
      el('span', {}, ['Showing ', el('b', { className: 'text-slate-800', text: String(filtered.length) }), ' item(s)']),
      el('span', {}, ['Total: ', el('b', { className: 'text-slate-900', text: formatMoney(totalVal) })])
    ])
  );

  root.appendChild(
    el('div', { className: APP_STATE.colShowPhotos ? 'space-y-2.5' : 'space-y-1.5' },
      filtered.length
        ? filtered.map((item) => buildCollectionItemRowNode(item, APP_STATE.colShowPhotos))
        : [el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500', text: 'No items match your current filters. Tap Add / Scan to capture your first coin or note!' })]
    )
  );
  return root;
}

function clearColFilters() {
  APP_STATE.colFilters = { status: 'unsold', countries: [], categories: [], metals: [], denominations: [], rarities: [], tags: [], batchId: '' };
  _pendingColFilters = null;
  renderApp();
}

async function renderUnprocessedQueueView() {
  const queue = (await db.items.toArray()).filter((i) => i.isUnprocessed);
  return el('div', { className: 'space-y-3 pb-4' }, [
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2.5' }, [
      el('div', { className: 'flex items-center justify-between' }, [
        el('div', {}, [
          el('h2', { className: 'font-bold text-sm text-slate-900', text: 'To Be Processed (' + queue.length + ')' }),
          el('p', { className: 'text-[11px] text-slate-500', text: 'Tap any item to add photos/notes, or run batch AI below' })
        ])
      ]),
      el('button', {
        className: 'w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-xs active:scale-[0.99] transition',
        text: '✨ Process All Available (' + queue.length + ')',
        onclick: processUnprocessedQueueWithAI
      })
    ]),
    el('div', { className: 'space-y-2' },
      queue.length
        ? queue.map((item) => buildCollectionItemRowNode(item, true))
        : [el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500', text: 'All items in the queue have been processed!' })]
    )
  ]);
}

async function processUnprocessedQueueWithAI() {
  const queue = (await db.items.toArray()).filter((i) => i.isUnprocessed);
  if (!queue.length) return showToast('No unprocessed items remaining.');
  beginApiCall();
  try {
    await withScreenWakeLock(async () => {
      const forcePaid = queue.length > 20;
      let done = 0;

      for (let i = 0; i < queue.length; i++) {
        if (i > 0) await sleepMs(2000);
        const item = queue[i];
        try {
          showToast('Processing ' + (i + 1) + ' of ' + queue.length + '...', 12000);
          const res = await buildItemFromAiScan(
            { front: item.frontImage, back: item.backImage, extras: item.extraImages || [] },
            item.category === 'coin' || item.category === 'trade_coin' ? 'coin' : 'rect',
            item.batchId || '',
            item.specialDetails || '',
            forcePaid
          );
          await saveCollectionItem({
            ...item,
            ...res,
            aiNotes: item.aiNotes || '',
            originalAiIdentification: item.originalAiIdentification || res.originalAiIdentification || '',
            confirmedErrors: item.confirmedErrors || new Array(),
            storageLocation: item.storageLocation || '',
            specialDetails: item.specialDetails || '',
            isUnprocessed: false,
            needsRegrade: false
          });
          done++;
        } catch (err) {
          const left = queue.length - done;
          showToast('API limit reached — processed ' + done + ', ' + left + ' remaining in queue.', 6000);
          renderApp();
          return;
        }
      }
      showToast('Processed all ' + done + ' queued item(s)!');
      popView();
    });
  } finally {
    endApiCall();
  }
}
async function renderItemDetailView(uuid) {
  const item = await db.items.where('uuid').equals(uuid).first();
  if (!item) return el('div', { className: 'bg-white rounded-2xl p-6 text-center text-xs text-slate-500', text: 'Item not found.' });

  const isCoin = item.category === 'coin' || item.category === 'trade_coin';
  const activeThumb = resolveListThumbnail(item);
  const allPhotos = [
    { key: 'front', label: 'Obverse', src: item.frontImage },
    { key: 'back', label: 'Reverse', src: item.backImage },
    ...(item.extraImages || []).map((src, idx) => ({ key: idx, label: 'Extra ' + (idx + 1), src }))
  ].filter((p) => p.src);

  const root = el('div', { className: 'space-y-3 pb-6' });

  const cropAnySlotInInspector = async (slotKey, srcImg) => {
    const shape = (slotKey === 'front' || slotKey === 'back') && isCoin ? 'coin' : 'rect';
    const tier = isCoin && (slotKey === 'front' || slotKey === 'back') ? 'coin' : 'banknote_or_set';
    const cropped = await openInteractiveCropper(srcImg, shape, tier);
    if (!cropped) return;
    if (slotKey === 'front') await saveCollectionItem({ ...item, frontImage: cropped });
    else if (slotKey === 'back') await saveCollectionItem({ ...item, backImage: cropped });
    else if (typeof slotKey === 'number') {
      const nextExtras = (item.extraImages || new Array()).slice();
      nextExtras[slotKey] = cropped;
      await saveCollectionItem({ ...item, extraImages: nextExtras });
    }
    showToast('Photo cropped & updated');
    renderApp();
  };

  const makeSideBox = (sideKey, labelText, imgSrc) => {
    const innerFrame = el(
      'div',
      {
        className: 'w-full aspect-square ' + (isCoin ? 'rounded-full overflow-hidden' : 'rounded-lg overflow-hidden') + ' flex items-center justify-center'
      },
      Array.of(
        imgSrc
          ? el('img', { src: imgSrc, className: 'w-full h-full ' + (isCoin ? 'coin-circle' : 'object-contain') })
          : el('span', { className: 'text-xs text-amber-300 underline', text: '+ Add ' + labelText })
      )
    );

    const quickTools = imgSrc
      ? el('div', { className: 'absolute top-1.5 right-1.5 flex items-center gap-1' }, Array.of(
          el('button', {
            className: 'text-[10px] font-bold bg-black/65 text-amber-300 px-1.5 h-6 rounded-full flex items-center justify-center active:scale-90',
            text: '↻90°',
            onclick: async (e) => {
              e.stopPropagation();
              const shape = isCoin ? 'coin' : 'rect';
              const tier = isCoin ? 'coin' : 'banknote_or_set';
              const rotated = await rotateImageDataUrl(imgSrc, 90, shape, tier);
              await saveCollectionItem({ ...item, [sideKey === 'front' ? 'frontImage' : 'backImage']: rotated });
              renderApp();
            }
          })
        ))
      : null;

    return el(
      'div',
      {
        className: 'relative coin-well rounded-xl p-2.5 flex flex-col items-center justify-center cursor-pointer',
        onclick: () => {
          if (imgSrc) openPhotoInspector(imgSrc, item.title + ' • ' + labelText, () => cropAnySlotInInspector(sideKey, imgSrc));
          else openItemPhotoEditor(item.uuid, sideKey);
        }
      },
      Array.of(
        innerFrame,
        el('span', { className: 'absolute bottom-1.5 left-2 text-[10px] font-medium text-white/85 bg-black/55 px-1.5 py-0.5 rounded', text: labelText }),
        quickTools
      )
    );
  };

  const extraStripItems = allPhotos.map((p) => {
    const isPinned = p.src === activeThumb;
    const isRoundThumb = isCoin && (p.key === 'front' || p.key === 'back');
    return el('div', { className: 'shrink-0 flex flex-col items-center gap-1' }, Array.of(
      el('div', { className: 'relative' }, Array.of(
        el(
          'div',
          {
            className: 'w-14 h-14 coin-well ' + (isRoundThumb ? 'rounded-full' : 'rounded-xl') + ' overflow-hidden border-2 ' + (isPinned ? 'border-amber-400' : 'border-transparent') + ' cursor-pointer',
            onclick: () => openPhotoInspector(p.src, item.title + ' • ' + p.label, () => cropAnySlotInInspector(p.key, p.src))
          },
          Array.of(el('img', { src: p.src, className: 'w-full h-full ' + (isRoundThumb ? 'coin-circle' : 'object-cover') }))
        ),
        el('button', {
          className: 'absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm active:scale-90',
          text: '✕',
          ariaLabel: 'Delete ' + p.label,
          onclick: async (e) => {
            e.stopPropagation();
            if (!window.confirm('Delete ' + p.label + ' photo?')) return;
            const nextFront = p.key === 'front' ? '' : item.frontImage;
            const nextBack = p.key === 'back' ? '' : item.backImage;
            const nextExtras = typeof p.key === 'number'
              ? (item.extraImages || new Array()).filter((_, idx) => idx !== p.key)
              : (item.extraImages || new Array());
            const nextOverride = item.listThumbnailOverride === p.key ? '' : item.listThumbnailOverride;
            await saveCollectionItem({
              ...item,
              frontImage: nextFront,
              backImage: nextBack,
              extraImages: nextExtras,
              listThumbnailOverride: nextOverride,
              needsRegrade: true
            });
            showToast('Deleted ' + p.label);
            renderApp();
          }
        })
      )),
      el('button', {
        className: 'text-[9px] font-semibold px-1.5 py-0.5 rounded ' + (isPinned ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-600'),
        text: isPinned ? '✓ List Photo' : 'Use in List',
        onclick: async () => { const parsedKey = isNaN(Number(p.key)) ? p.key : Number(p.key); await saveCollectionItem({ ...item, listThumbnailOverride: parsedKey }); showToast('Updated list thumbnail'); renderApp(); }
      })
    ));
  });

  const addExtraBtn = el(
    'button',
    {
      className: 'shrink-0 w-14 h-14 rounded-xl border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-500 text-[10px] font-semibold cursor-pointer hover:border-blue-500',
      onclick: () => openItemPhotoEditor(item.uuid, '')
    },
    Array.of(el('span', { className: 'text-base leading-none', text: '+' }), el('span', { text: 'Photo' }))
  );

  const swapSidesBtn = (item.frontImage || item.backImage)
    ? el('button', {
        className: 'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-extrabold shadow-md border-2 border-white flex items-center justify-center active:scale-90 transition',
        text: '⇄',
        title: 'Swap Obverse & Reverse',
        onclick: async (e) => {
          e.stopPropagation();
          const nextOverride = item.listThumbnailOverride === 'front' ? 'back' : (item.listThumbnailOverride === 'back' ? 'front' : item.listThumbnailOverride);
          await saveCollectionItem({
            ...item,
            frontImage: item.backImage || '',
            backImage: item.frontImage || '',
            listThumbnailOverride: nextOverride,
            needsRegrade: true
          });
          showToast('Swapped Obverse & Reverse');
          renderApp();
        }
      })
    : null;

  root.appendChild(
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3 shadow-sm space-y-2.5' }, Array.of(
      el('div', { className: 'relative grid grid-cols-2 gap-2.5' }, Array.of(makeSideBox('front', 'Obverse', item.frontImage), makeSideBox('back', 'Reverse', item.backImage), swapSidesBtn)),
      el('div', { className: 'flex items-center gap-2.5 overflow-x-auto no-scrollbar pt-1' }, Array.of(...extraStripItems, addExtraBtn))
    ))
  );

  if (!item.isUnprocessed) {
    const dupes = (await db.items.toArray()).filter((other) =>
      other.uuid !== item.uuid &&
      !other.isSold &&
      !other.isUnprocessed &&
      String(other.country || '').toLowerCase() === String(item.country || '').toLowerCase() &&
      String(other.year || '') === String(item.year || '') &&
      String(other.denomination || '').toLowerCase() === String(item.denomination || '').toLowerCase() &&
      String(other.mintmark || 'None').toLowerCase() === String(item.mintmark || 'None').toLowerCase()
    );
    if (dupes.length > 0) {
      root.appendChild(
        el('div', {
          className: 'bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs shadow-2xs cursor-pointer',
          onclick: () => pushView({ screen: 'itemDetail', uuid: dupes.at(0).uuid })
        }, Array.of(
          el('span', { className: 'font-semibold', text: '⚠️ Possible Duplicate: ' + dupes.length + ' similar item(s) in Collection (' + (dupes.at(0).grade || 'Ungraded') + ')' }),
          el('span', { className: 'font-bold underline shrink-0', text: 'View ›' })
        ))
      );
    }
  }


  if (item.isUnprocessed) {
    root.appendChild(
      el('div', { className: 'bg-white rounded-2xl border border-blue-200 p-4 shadow-sm text-center space-y-2.5' }, [
        el('div', { className: 'text-xl font-extrabold text-blue-600 tracking-tight', text: 'Unprocessed' }),
        el('p', { className: 'text-xs text-slate-500', text: 'Add extra photos, varieties, or special details below before running AI.' }),
        el('button', {
          className: 'w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold',
          text: '✨ Process This Item Now',
          onclick: () => runUnifiedRegradeAndReprice(item.uuid)
        })
      ])
    );
  } else {
    const titleHeading = attachTitleTapAndSearch(el('h2', { className: 'font-extrabold text-base text-slate-900 leading-snug', text: item.title }), item.title);
    const gradeInput = el('input', {
      type: 'text', value: item.grade || '',
      className: 'w-full bg-transparent font-bold text-slate-900 focus:outline-none mt-0.5',
      onchange: async (e) => { await saveCollectionItem({ ...item, grade: e.target.value, needsRegrade: false }); showToast('Saved grade'); renderApp(); }
    });
    const mmInput = el('input', {
      type: 'text', value: item.mintmark || '',
      className: 'w-full bg-transparent font-bold text-slate-900 focus:outline-none mt-0.5',
      onchange: async (e) => {
        const trimmed = e.target.value.trim();
        const isKnown = Boolean(trimmed) && trimmed.toLowerCase() !== 'unknown';
        await saveCollectionItem({ ...item, mintmark: trimmed || 'None', mintmarkVerified: isKnown, needsRegrade: true });
        showToast('Mintmark saved');
        renderApp();
      }
    });

    const aiBtnLabel = item.needsRegrade ? '✨ Re-Grade & Re-Price with AI' : '✨ Re-Price with AI';
    root.appendChild(
      el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-3' }, [
        el('div', { className: 'flex items-start justify-between gap-2' }, [
          el('div', { className: 'min-w-0 flex-1' }, [
            titleHeading,
            el('div', { className: 'flex items-center gap-1.5 mt-1 flex-wrap' }, [
              el('span', { className: 'text-xs text-slate-500', text: item.country + ' • ' + item.year }),
              item.metal ? el('span', { className: 'text-[10px] font-semibold px-2 py-0.5 rounded border ' + getMetalBadgeClass(item.metal), text: item.metal }) : null,
              item.isProof ? el('span', { className: 'text-[10px] font-semibold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200', text: 'Proof' }) : null,
              (item.category === 'carded' || item.isCarded) ? el('span', { className: 'text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200', text: 'Carded' }) : null,
              (item.category === 'set' || item.isSetItem) ? el('span', { className: 'text-[10px] font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200', text: 'Set' }) : null,
              ...(item.tags || []).map((t) => el('span', { className: 'text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200', text: t }))
            ])
          ]),
          el('span', { className: 'text-xs font-extrabold px-2.5 py-1 rounded-lg border shrink-0 whitespace-nowrap ' + getGradeBadgeClass(item.grade), text: item.grade || 'Ungraded' })
        ]),
        el('div', { className: 'grid grid-cols-2 gap-2.5' }, [
          el('div', { className: 'bg-slate-50 rounded-xl p-2.5 border border-slate-200/80 text-center' }, [
            el('div', { className: 'text-[11px] font-medium text-slate-500', text: 'Value' }),
            el('div', { className: 'text-lg font-extrabold text-amber-600 mt-0.5', text: formatMoney(item.valueAud) })
          ]),
          el('div', { className: 'bg-slate-50 rounded-xl p-2.5 border border-slate-200/80 text-center' }, [
            el('div', { className: 'text-[11px] font-medium text-slate-500', text: 'Bullion' }),
            el('div', { className: 'text-lg font-extrabold text-slate-800 mt-0.5', text: formatMoney(item.bullionAud) })
          ])
        ]),
        el('div', { className: 'grid grid-cols-2 gap-2 text-xs' }, [
          el('label', { className: 'bg-slate-50 rounded-xl p-2 border border-slate-200/80 block' }, [el('span', { className: 'text-[10px] text-slate-400 block', text: 'Grade' }), gradeInput]),
          el('label', { className: 'bg-slate-50 rounded-xl p-2 border border-slate-200/80 block' }, [el('span', { className: 'text-[10px] text-slate-400 block', text: 'Mintmark' + (item.mintmarkVerified ? ' (Fact)' : '') }), mmInput]),
          el('div', { className: 'bg-slate-50 rounded-xl p-2 border border-slate-200/80' }, [el('span', { className: 'text-[10px] text-slate-400 block', text: 'Mintage' }), el('span', { className: 'font-bold text-slate-900 mt-0.5 block', text: item.mintage || 'Unknown' })]),
          el('div', { className: 'bg-slate-50 rounded-xl p-2 border border-slate-200/80' }, Array.of(el('span', { className: 'text-[10px] text-slate-400 block', text: 'Rarity' }), el('span', { className: 'font-bold text-slate-900 mt-0.5 block', text: item.rarity || 'Common' })))
        ]),
        el('div', { className: 'grid grid-cols-3 gap-2' }, Array.of(
          el('button', {
            className: 'py-2.5 px-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold flex items-center justify-center gap-1 active:scale-[0.99] transition',
            text: '✏️ Edit',
            onclick: () => pushView({ screen: 'editItemDetails', uuid: item.uuid })
          }),
          el('button', {
            className: 'col-span-2 py-2.5 px-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.99] transition',
            text: aiBtnLabel,
            onclick: () => runUnifiedRegradeAndReprice(item.uuid)
          })
        ))
      ])
    );
  }

  if ((item.notes || '').trim()) {
    root.appendChild(
      el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-1' }, Array.of(
        el('div', { className: 'text-xs font-bold text-slate-800', text: '📖 Item Description' }),
        el('p', { className: 'text-xs text-slate-600 leading-relaxed whitespace-pre-line', text: item.notes.trim() })
      ))
    );
  }


  if (!item.isUnprocessed && !item.mintmarkVerified && (!item.mintmark || item.mintmark === 'Unknown') && item.mintmarkGuide) {
    const mmOpts = (item.mintmarkGuide.options || []).map((opt) =>
      el('button', {
        className: 'px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-800 text-xs font-semibold border border-slate-200',
        text: '✓ ' + opt,
        onclick: async () => { await saveCollectionItem({ ...item, mintmark: opt, mintmarkVerified: true, needsRegrade: true }); showToast('Confirmed mintmark: ' + opt); renderApp(); }
      })
    );
    root.appendChild(
      el('div', { className: 'bg-white rounded-2xl border border-amber-200 p-3.5 shadow-sm space-y-2' }, [
        el('div', { className: 'flex items-center justify-between' }, [
          el('span', { className: 'text-xs font-bold text-amber-900', text: '🔍 Mintmark Identification Guide' }),
          el('span', { className: 'text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800', text: 'Unverified' })
        ]),
        el('p', { className: 'text-xs text-slate-600', text: item.mintmarkGuide.summary || 'Check coin for mintmark and select below:' }),
        el('div', { className: 'flex flex-wrap gap-1.5 pt-1' }, mmOpts)
      ])
    );
  }

  const pendingErrors = (item.pendingErrors || []).filter(
    (err) => !(item.confirmedErrors || []).some((c) => c.id === err.id) && !(item.dismissedErrors || []).includes(err.id)
  );
  for (const err of pendingErrors) {
    root.appendChild(
      el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-2' }, [
        el('div', { className: 'flex items-start justify-between gap-2' }, [
          el('div', {}, [
            el('span', { className: 'text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded', text: 'Known Variety / Error Check' }),
            el('h4', { className: 'font-bold text-xs text-slate-900 mt-1', text: err.name + (err.valuePremiumAud ? ' (' + err.valuePremiumAud + ')' : '') })
          ]),
          el('div', { className: 'flex gap-1.5 shrink-0' }, [
            el('button', { className: 'px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold', text: '✓ Yes', onclick: async () => { await saveCollectionItem({ ...item, confirmedErrors: [...(item.confirmedErrors || []), err], needsRegrade: true }); showToast('Added variety: ' + err.name); renderApp(); } }),
            el('button', { className: 'px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold', text: '✕ No', onclick: async () => { await saveCollectionItem({ ...item, dismissedErrors: [...(item.dismissedErrors || []), err.id] }); renderApp(); } })
          ])
        ]),
        el('p', { className: 'text-xs text-slate-600', text: err.description || '' })
      ])
    );
  }

  const manualErrInput = el('input', { type: 'text', placeholder: 'Add known error / variety...', className: 'flex-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500' });
  const confirmedPills = (item.confirmedErrors || []).length
    ? (item.confirmedErrors || []).map((e) => el('span', { className: 'inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200', text: '✓ ' + e.name }))
    : [el('span', { className: 'text-xs text-slate-400', text: 'None recorded' })];

  root.appendChild(
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-2' }, [
      el('div', { className: 'text-xs font-bold text-slate-900', text: 'Confirmed Errors & Varieties' }),
      el('div', { className: 'flex flex-wrap gap-1.5' }, confirmedPills),
      el('div', { className: 'flex gap-1.5 pt-1' }, [
        manualErrInput,
        el('button', {
          className: 'px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-bold',
          text: '+ Add',
          onclick: async () => {
            const name = manualErrInput.value.trim();
            if (!name) return;
            await saveCollectionItem({ ...item, confirmedErrors: [...(item.confirmedErrors || []), { id: 'manual_' + Date.now(), name, description: 'Owner-confirmed variety' }], needsRegrade: true });
            showToast('Added variety: ' + name);
            renderApp();
          }
        })
      ])
    ])
  );

  const tagInput = el('input', { type: 'text', placeholder: 'Add custom tag (e.g. RAM, Perth Mint)...', className: 'flex-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500' });
  const quickFlags = [
    { key: 'Proof', active: Boolean(item.isProof), toggle: () => ({ isProof: !item.isProof, needsRegrade: true }) },
    { key: 'Carded', active: item.category === 'carded' || Boolean(item.isCarded), toggle: () => { const next = !(item.category === 'carded' || item.isCarded); return { isCarded: next, category: next ? 'carded' : 'coin', isSetItem: next ? false : item.isSetItem, needsRegrade: true }; } },
    { key: 'Set', active: item.category === 'set' || Boolean(item.isSetItem), toggle: () => { const next = !(item.category === 'set' || item.isSetItem); return { isSetItem: next, category: next ? 'set' : 'coin', isCarded: next ? false : item.isCarded, needsRegrade: true }; } }
  ];

  root.appendChild(
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-2' }, [
      el('div', { className: 'text-xs font-bold text-slate-900', text: 'Strike, Packaging & Tags' }),
      el('div', { className: 'flex flex-wrap gap-1.5' }, [
        ...quickFlags.map((f) => el('button', {
          className: 'px-2.5 py-1 rounded-lg text-xs font-semibold border transition ' + (f.active ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-700 border-slate-200'),
          text: (f.active ? '✓ ' : '+ ') + f.key,
          onclick: async () => { await saveCollectionItem({ ...item, ...f.toggle() }); renderApp(); }
        })),
        ...(item.tags || []).map((t) => el('button', {
          className: 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200',
          text: t + ' ✕',
          onclick: async () => { await saveCollectionItem({ ...item, tags: (item.tags || []).filter((x) => x !== t) }); renderApp(); }
        }))
      ]),
      el('div', { className: 'flex gap-1.5 pt-1' }, [
        tagInput,
        el('button', {
          className: 'px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-bold',
          text: '+ Tag',
          onclick: async () => {
            const val = tagInput.value.trim();
            if (!val) return;
            await saveCollectionItem({ ...item, tags: [...new Set([...(item.tags || []), val])] });
            renderApp();
          }
        })
      ])
    ])
  );

  const specialTextarea = el('textarea', {
    rows: '2',
    placeholder: 'e.g. 4 Ducat solid .986 gold, 1988 issue, contemporary forgery...',
    className: 'w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500',
    text: item.specialDetails || '',
    onchange: async (e) => {
      await saveCollectionItem({ ...item, specialDetails: e.target.value, needsRegrade: true });
      showToast('Saved special details — tap Re-Grade & Re-Price to apply');
      renderApp();
    }
  });

  const locInput = el('input', {
    type: 'text', value: item.storageLocation || '', placeholder: 'e.g. Safe Box 1, Album 2 Page 4...',
    className: 'w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500',
    onchange: async (e) => { await saveCollectionItem({ ...item, storageLocation: e.target.value }); showToast('Saved location'); renderApp(); }
  });

  const soldCheckbox = el('input', {
    type: 'checkbox', checked: Boolean(item.isSold), className: 'w-5 h-5 accent-slate-900 rounded cursor-pointer',
    onchange: async (e) => { await saveCollectionItem({ ...item, isSold: e.target.checked }); showToast(e.target.checked ? 'Marked as Sold' : 'Restored to active collection'); renderApp(); }
  });

  root.appendChild(
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-3' }, [
      el('label', { className: 'block' }, [el('span', { className: 'text-[11px] font-semibold text-slate-600 block mb-1', text: 'Special Details (Error description, Forgery status, Notes)' }), specialTextarea]),
      el('label', { className: 'block' }, [el('span', { className: 'text-[11px] font-semibold text-slate-600 block mb-1', text: 'Storage Location' }), locInput]),
      !item.isUnprocessed
        ? el('div', { className: 'flex items-center justify-between pt-2 border-t border-slate-100' }, [
            el('div', {}, [el('div', { className: 'text-xs font-bold text-slate-900', text: 'Mark as Sold' }), el('div', { className: 'text-[10px] text-slate-500', text: 'Hides from default lists & excludes from AU checklist counts' })]),
            soldCheckbox
          ])
        : null,
      el('div', { className: 'pt-2 border-t border-slate-100' }, [
        el('button', {
          className: 'w-full py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold active:bg-rose-100',
          text: '🗑️ Delete Item',
          onclick: async () => {
            if (!window.confirm('Permanently delete "' + item.title + '" from your database?')) return;
            await deleteCollectionItem(item.uuid);
            showToast('Item deleted');
            popView();
          }
        })
      ])
    ])
  );
  return root;
}

async function openItemPhotoEditor(uuid, preferredSlot = '') {
  const item = await db.items.where('uuid').equals(uuid).first();
  if (!item) return;
  const extras = [...(item.extraImages || [])];
  const nextEmptySlot = preferredSlot || (
    !item.frontImage ? 'front' :
    !item.backImage ? 'back' :
    'extra_' + Math.min(9, extras.length)
  );
  APP_STATE.photoEditTargetUuid = uuid;
  APP_STATE.subjectType = (item.category === 'coin' || item.category === 'trade_coin') ? 'coin' : 'rect';
  APP_STATE.currentCapture = { front: item.frontImage || '', back: item.backImage || '', extras };
  APP_STATE.activeSlot = nextEmptySlot;
  pushView({ screen: 'editItemPhotos', uuid });
}

async function saveEditedItemPhotosAndReturn() {
  const uuid = APP_STATE.photoEditTargetUuid;
  const item = await db.items.where('uuid').equals(uuid).first();
  if (item) {
    const cap = APP_STATE.currentCapture;
    await saveCollectionItem({
      ...item,
      frontImage: cap.front || '',
      backImage: cap.back || '',
      extraImages: (cap.extras || []).filter(Boolean),
      needsRegrade: true
    });
    showToast('Photos saved to ' + item.title);
  }
  APP_STATE.photoEditTargetUuid = '';
  APP_STATE.currentCapture = { front: '', back: '', extras: [] };
  APP_STATE.activeSlot = 'front';
  popView();
}
async function renderEditItemDetailsView(uuid) {
  const item = await db.items.where('uuid').equals(uuid).first();
  if (!item) return el('div', { className: 'bg-white rounded-2xl p-6 text-center text-xs text-slate-500', text: 'Item not found.' });

  const origAiText = item.originalAiIdentification || Array.of(
    'Title: ' + (item.title || 'N/A'),
    'Country: ' + (item.country || 'N/A') + ' | Year: ' + (item.year || 'N/A') + ' | Denom: ' + (item.denomination || 'N/A'),
    'Grade: ' + (item.grade || 'N/A') + ' | Metal: ' + (item.metal || 'N/A') + ' (' + (Number(item.fineWeightOz) || 0) + ' oz)',
    'Mintmark: ' + (item.mintmark || 'None') + ' | Value: ' + formatMoney(item.valueAud)
  ).join('\n');

  const draft = {
    title: item.title || '',
    category: item.category || 'coin',
    country: item.country || 'Australia',
    year: String(item.year || ''),
    denomination: item.denomination || '',
    grade: item.grade || '',
    mintmark: item.mintmark || '',
    mintmarkVerified: Boolean(item.mintmarkVerified),
    metal: item.metal || '',
    fineWeightOz: String(item.fineWeightOz || 0),
    mintage: item.mintage || '',
    rarity: item.rarity || 'Common',
    valueAud: String(Number(item.valueAud) || 0),
    bullionAud: String(Number(item.bullionAud) || 0),
    faceValueAud: String(Number(item.faceValueAud) || 0),
    serialNumber: item.serialNumber || '',
    signatures: item.signatures || '',
    isProof: Boolean(item.isProof),
    isCarded: item.category === 'carded' || Boolean(item.isCarded),
    isSetItem: item.category === 'set' || Boolean(item.isSetItem),
    isCommemorative: Boolean(item.isCommemorative),
    notes: item.notes || '',
    aiNotes: item.aiNotes || ''
  };
  let aiNotesManuallyEdited = false;

  const mkInput = (key, type = 'text', placeholder = '') => el('input', {
    type,
    value: draft[key],
    placeholder,
    className: 'w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500',
    oninput: (e) => { draft[key] = e.target.value; }
  });
  const catSelect = el('select', {
    className: 'w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-900',
    onchange: (e) => {
      draft.category = e.target.value;
      if (draft.category === 'carded') { draft.isCarded = true; draft.isSetItem = false; }
      else if (draft.category === 'set') { draft.isSetItem = true; draft.isCarded = false; }
    }
  }, Array.of(
    { v: 'coin', l: 'Coin' }, { v: 'carded', l: 'Carded Coin' }, { v: 'set', l: 'Set' },
    { v: 'trade_coin', l: 'Trade Coin' }, { v: 'pnc', l: 'PNC' }, { v: 'banknote', l: 'Banknote' }
  ).map((o) => el('option', { value: o.v, selected: draft.category === o.v, text: o.l })));

  const raritySelect = el('select', {
    className: 'w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-900',
    onchange: (e) => { draft.rarity = e.target.value; }
  }, 'Common,Scarce,Rare,Key Date'.split(',').map((r) => el('option', { value: r, selected: draft.rarity === r, text: r })));

  const notesArea = el('textarea', {
    rows: 2,
    placeholder: 'Public item description / historical notes...',
    className: 'w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500',
    text: draft.notes,
    oninput: (e) => { draft.notes = e.target.value; }
  });

  const aiNotesArea = el('textarea', {
    rows: 3,
    placeholder: 'Automatically records only the newest values whenever you edit fields above...',
    className: 'w-full bg-amber-50/70 border border-amber-300 rounded-xl p-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:border-amber-500',
    text: draft.aiNotes,
    oninput: (e) => { draft.aiNotes = e.target.value; aiNotesManuallyEdited = true; }
  });

  const origAiArea = el('textarea', {
    rows: 4,
    readonly: true,
    disabled: true,
    className: 'w-full bg-slate-100 border border-slate-200 rounded-xl p-2.5 text-[11px] font-mono text-slate-600 select-text cursor-not-allowed',
    text: origAiText
  });

  const mkCheck = (key, label) => el('label', { className: 'flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer' }, Array.of(
    el('input', { type: 'checkbox', checked: draft[key], className: 'accent-slate-900 w-4 h-4', onchange: (e) => { draft[key] = e.target.checked; } }),
    el('span', { text: label })
  ));
  const saveEdits = async () => {
    const normCountry = normalizeStandardCountry(draft.country);
    const changes = new Array();
    if (draft.title.trim() !== (item.title || '')) changes.push('Title: ' + draft.title.trim());
    if (draft.category !== (item.category || 'coin')) changes.push('Category: ' + draft.category);
    if (normCountry !== (item.country || '')) changes.push('Country: ' + normCountry);
    if (draft.year.trim() !== String(item.year || '')) changes.push('Year: ' + draft.year.trim());
    if (draft.denomination.trim() !== (item.denomination || '')) changes.push('Denomination: ' + draft.denomination.trim());
    if (draft.grade.trim() !== (item.grade || '')) changes.push('Grade: ' + draft.grade.trim());
    if (draft.mintmark.trim() !== (item.mintmark || '')) changes.push('Mintmark: ' + (draft.mintmark.trim() || 'None'));
    if (draft.metal.trim() !== (item.metal || '')) changes.push('Metal: ' + draft.metal.trim());
    if (Number(draft.fineWeightOz) !== (Number(item.fineWeightOz) || 0)) changes.push('Fine Weight: ' + (Number(draft.fineWeightOz) || 0) + ' oz');
    if (draft.mintage.trim() !== (item.mintage || '')) changes.push('Mintage: ' + draft.mintage.trim());
    if (draft.rarity !== (item.rarity || 'Common')) changes.push('Rarity: ' + draft.rarity);
    if (Number(draft.valueAud) !== (Number(item.valueAud) || 0)) changes.push('Value AUD: $' + (Number(draft.valueAud) || 0));
    if (Number(draft.bullionAud) !== (Number(item.bullionAud) || 0)) changes.push('Bullion AUD: $' + (Number(draft.bullionAud) || 0));
    if (Number(draft.faceValueAud) !== (Number(item.faceValueAud) || 0)) changes.push('Face Value AUD: $' + (Number(draft.faceValueAud) || 0));
    if (draft.isProof !== Boolean(item.isProof)) changes.push('Proof: ' + (draft.isProof ? 'Yes' : 'No'));
    if (draft.isCarded !== Boolean(item.category === 'carded' || item.isCarded)) changes.push('Carded: ' + (draft.isCarded ? 'Yes' : 'No'));
    if (draft.isSetItem !== Boolean(item.category === 'set' || item.isSetItem)) changes.push('Set: ' + (draft.isSetItem ? 'Yes' : 'No'));
    if (draft.isCommemorative !== Boolean(item.isCommemorative)) changes.push('Commemorative: ' + (draft.isCommemorative ? 'Yes' : 'No'));
    if (draft.notes.trim() !== (item.notes || '')) changes.push('Notes: ' + draft.notes.trim());

    const nextAiNotes = aiNotesManuallyEdited ? draft.aiNotes.trim() : (changes.length ? changes.join('; ') : (item.aiNotes || ''));
    const resolvedCategory = draft.isSetItem ? 'set' : draft.isCarded ? 'carded' : (draft.category === 'set' || draft.category === 'carded' ? 'coin' : draft.category);

    await saveCollectionItem({
      ...item, title: draft.title.trim() || item.title, category: resolvedCategory, country: normCountry,
      year: draft.year.trim(), denomination: draft.denomination.trim(), grade: draft.grade.trim(),
      mintmark: draft.mintmark.trim() || 'None', mintmarkVerified: draft.mintmarkVerified,
      metal: draft.metal.trim(), fineWeightOz: Number(draft.fineWeightOz) || 0,
      mintage: draft.mintage.trim(), rarity: draft.rarity, valueAud: Number(draft.valueAud) || 0,
      bullionAud: Number(draft.bullionAud) || 0, faceValueAud: Number(draft.faceValueAud) || 0,
      serialNumber: draft.serialNumber.trim(), signatures: draft.signatures.trim(),
      isProof: draft.isProof, isCarded: draft.isCarded, isSetItem: draft.isSetItem,
      isCommemorative: draft.isCommemorative, notes: draft.notes.trim(), aiNotes: nextAiNotes,
      originalAiIdentification: origAiText, needsRegrade: changes.length > 0 ? true : item.needsRegrade
    });
    showToast('Saved details' + (!aiNotesManuallyEdited && changes.length ? ' & updated AI Notes' : ''));
    popView();
  };

  return el('div', { className: 'space-y-3 pb-8' }, Array.of(
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2.5' }, Array.of(
      el('div', { className: 'flex items-center justify-between' }, Array.of(
        el('h2', { className: 'font-extrabold text-sm text-slate-900', text: '✏️ Edit Item Details' }),
        el('span', { className: 'text-[10px] font-semibold text-slate-400', text: 'Manual Override Mode' })
      )),
      el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Title ([Year] [Country] [Denom] [Theme])' }), mkInput('title', 'text', 'e.g. 2024 Australia $1'))),
      el('div', { className: 'grid grid-cols-2 gap-2' }, Array.of(
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Category' }), catSelect)),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Country (US / UK / Australia)' }), mkInput('country')))
      )),
      el('div', { className: 'grid grid-cols-3 gap-2' }, Array.of(
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Year' }), mkInput('year'))),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Denomination' }), mkInput('denomination'))),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Grade' }), mkInput('grade')))
      )),
      el('div', { className: 'grid grid-cols-2 gap-2' }, Array.of(
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Metal (e.g. Gold .917)' }), mkInput('metal'))),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Fine Weight (troy oz)' }), mkInput('fineWeightOz', 'number')))
      )),
      el('div', { className: 'grid grid-cols-3 gap-2' }, Array.of(
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Mintmark' }), mkInput('mintmark'))),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Mintage' }), mkInput('mintage'))),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Rarity' }), raritySelect))
      )),
      el('div', { className: 'grid grid-cols-3 gap-2' }, Array.of(
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Value (USD)' }), mkInput('valueAud', 'number'))),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Bullion (USD)' }), mkInput('bullionAud', 'number'))),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Note Face (USD)' }), mkInput('faceValueAud', 'number')))
      )),
      el('div', { className: 'grid grid-cols-2 gap-2' }, Array.of(
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Serial / Prefix (Notes)' }), mkInput('serialNumber'))),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Signatures (Notes)' }), mkInput('signatures')))
      )),
      el('div', { className: 'grid grid-cols-2 gap-2 pt-1' }, Array.of(
        mkCheck('isProof', 'Proof Strike'), mkCheck('isCarded', 'Carded Packaging'),
        mkCheck('isSetItem', 'Multi-Coin Set'), mkCheck('isCommemorative', 'Commemorative'),
        mkCheck('mintmarkVerified', 'Mintmark Verified')
      )),
      el('label', { className: 'block pt-1' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Item Description / Public Notes' }), notesArea))
    )),
    el('div', { className: 'bg-white rounded-2xl border border-amber-200 p-3.5 shadow-xs space-y-2' }, Array.of(
      el('div', { className: 'flex items-center justify-between' }, Array.of(
        el('span', { className: 'text-xs font-bold text-amber-900', text: '🔒 Hidden AI Notes (Latest Edit Data Only)' }),
        el('span', { className: 'text-[10px] font-semibold text-amber-700', text: 'AI Read-Only' })
      )),
      aiNotesArea
    )),
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2' }, Array.of(
      el('div', { className: 'flex items-center justify-between' }, Array.of(
        el('span', { className: 'text-xs font-bold text-slate-700', text: '🤖 Original AI Identification' }),
        el('span', { className: 'text-[10px] font-semibold text-slate-400', text: 'Read-Only' })
      )),
      origAiArea
    )),
    el('div', { className: 'grid grid-cols-2 gap-2.5' }, Array.of(
      el('button', { className: 'py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold', text: 'Cancel', onclick: popView }),
      el('button', { className: 'py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-xs active:opacity-90', text: '💾 Save Details', onclick: saveEdits })
    ))
  ));
}

function computeRepricedUsdValues(itemObj, aiRes) {
  const melt = computeItemBullionUsd(itemObj);
  const liveBullionUsd = melt.bullionUsd;
  const aiBullionUsd = Number(aiRes.bullionAud) || 0;
  const aiValueUsd = Number(aiRes.valueAud) || Number(itemObj.valueAud) || 0;

  let calculatedValueUsd = aiValueUsd;
  if (liveBullionUsd > 0 && aiBullionUsd > 0) {
    const pctDiff = Math.abs(liveBullionUsd - aiBullionUsd) / aiBullionUsd;
    if (pctDiff > 0.025) {
      const numismaticPremiumUsd = Math.max(0, aiValueUsd - aiBullionUsd);
      calculatedValueUsd = Number((liveBullionUsd + numismaticPremiumUsd).toFixed(2));
    }
  }
  const finalValueUsd = Math.max(liveBullionUsd, calculatedValueUsd);
  return {
    goldBullionUsd: melt.goldBullionUsd || Number(aiRes.goldBullionAud) || 0,
    silverBullionUsd: melt.silverBullionUsd || Number(aiRes.silverBullionAud) || 0,
    bullionUsd: liveBullionUsd || aiBullionUsd,
    valueUsd: finalValueUsd
  };
}

async function runUnifiedRegradeAndReprice(uuid) {
  const item = await db.items.where('uuid').equals(uuid).first();
  if (!item) return;
  try {
    await refreshLiveBullionAndFx();
    const doRegrade = Boolean(item.needsRegrade || item.isUnprocessed);
    showToast(doRegrade ? 'Re-identifying, re-grading & re-pricing in AUD...' : 'Re-pricing live AUD values...', 10000);
    const res = await aiRegradeAndRepriceItem(item, { regradeAllowed: doRegrade });
    const nextMetal = doRegrade ? (res.metal || item.metal) : item.metal;
    const nextOz = doRegrade && res.fineWeightOz !== undefined ? Number(res.fineWeightOz) : item.fineWeightOz;
    const priced = computeRepricedUsdValues({ ...item, ...res, metal: nextMetal, fineWeightOz: nextOz }, res);
    await saveCollectionItem({
      ...item,
      title: doRegrade ? (res.title || item.title) : item.title,
      category: doRegrade ? (res.category || item.category) : item.category,
      isProof: doRegrade && typeof res.isProof === 'boolean' ? res.isProof : item.isProof,
      faceValueAud: Number(res.faceValueAud) || Number(item.faceValueAud) || 0,
      country: doRegrade ? (res.country || item.country) : item.country,
      denomination: doRegrade ? (res.denomination || item.denomination) : item.denomination,
      year: doRegrade ? (res.year || item.year) : item.year,
      metal: nextMetal,
      fineWeightOz: nextOz,
      grade: doRegrade ? (res.grade || item.grade) : item.grade,
      mintage: doRegrade ? (res.mintage || item.mintage) : item.mintage,
      rarity: doRegrade ? (res.rarity || item.rarity) : item.rarity,
      goldBullionAud: priced.goldBullionUsd,
      silverBullionAud: priced.silverBullionUsd,
      bullionAud: priced.bullionUsd,
      valueAud: priced.valueUsd,
      notes: doRegrade ? (res.notes || item.notes) : item.notes,
      needsRegrade: false
    });
    showToast('Updated: ' + formatMoney(priced.valueUsd));
    renderApp();
  } catch (err) {
    showToast(err.message || 'AI update failed.');
  }
}

async function getLiveAuChecklist() {
  if (db.auChecklist) {
    const deletedList = await getSetting('deletedAuKeys', new Array());
    const deletedSet = new Set(Array.isArray(deletedList) ? deletedList : new Array());
    const existing = await db.auChecklist.toArray();
    const existingMap = new Map(existing.map((e) => [e.key, e]));
    if (typeof AU_CATALOG !== 'undefined' && typeof AU_CATALOG_MAP !== 'undefined') {
      const toDelete = new Array();
      for (const cur of existing) {
        if ((!AU_CATALOG_MAP[cur.key] && !cur.isCustomScanned) || deletedSet.has(cur.key)) {
          toDelete.push(cur.key);
        }
      }
      if (toDelete.length) await db.auChecklist.bulkDelete(toDelete);

      const toPut = new Array();
      for (const catEntry of AU_CATALOG) {
        if (deletedSet.has(catEntry.key)) continue;
        const cur = existingMap.get(catEntry.key);
        if (!cur) {
          toPut.push(catEntry);
        } else {
          const y = parseInt(cur.year, 10) || 0;
          const fixedSys = (y > 0 && y < 1966) ? 'PreDecimal' : cur.system;
          const needsImgSync = (!cur.image || cur.image.startsWith('data:image/svg+xml')) && !catEntry.image.startsWith('data:image/svg+xml');
          const hasValidAiComp = cur.composition && !cur.composition.includes('<$50') && !cur.composition.includes('/');
          const cleanComp = hasValidAiComp ? cur.composition : catEntry.composition;
          const needsTypeSync = cur.entryType !== catEntry.entryType || cur.label !== catEntry.label || cur.shortLabel !== catEntry.shortLabel || cur.composition !== cleanComp;
          if (fixedSys !== cur.system || needsImgSync || needsTypeSync) {
            toPut.push({
              ...cur,
              system: fixedSys,
              label: catEntry.label,
              shortLabel: catEntry.shortLabel,
              composition: cleanComp,
              entryType: catEntry.entryType,
              isDistinctDesign: catEntry.isDistinctDesign,
              image: needsImgSync ? catEntry.image : cur.image,
              fallbackImage: catEntry.fallbackImage
            });
          }
        }
      }
      if (toPut.length) await db.auChecklist.bulkPut(toPut);
    }
    return await db.auChecklist.toArray();
  }
  return typeof AU_CATALOG !== 'undefined' ? AU_CATALOG : [];
}
function matchActiveOwnedForChecklist(activeItems, entries) {
  const byKey = {};
  const activeByUuid = new Map(activeItems.filter((i) => !i.isSold && !i.isUnprocessed).map((i) => Array.of(i.uuid, i)));
  for (const e of entries) {
    byKey[e.key] = new Array();
    if (e.linkedItemUuid && activeByUuid.has(e.linkedItemUuid)) {
      byKey[e.key].push(activeByUuid.get(e.linkedItemUuid));
    } else if (e.manualHave) {
      byKey[e.key].push({ uuid: '', title: e.label, grade: 'Manual', valueAud: 0, isManualOnly: true, frontImage: e.image });
    }
  }
  for (const it of activeItems) {
    if (it.isSold || it.isUnprocessed) continue;
    if (it.checklistKey && byKey[it.checklistKey] && !byKey[it.checklistKey].some((x) => x.uuid === it.uuid)) {
      byKey[it.checklistKey].push(it);
      continue;
    }
    if ((it.country || '').toLowerCase() !== 'australia') continue;
    const isSet = it.category === 'set' || Boolean(it.isSetItem);
    const isCarded = it.category === 'carded' || Boolean(it.isCarded);
    const targetSys = it.isProof ? 'Proof' : (isSet || isCarded) ? 'Uncirculated' : null;

    if (targetSys) {
      const match = entries.find((e) => {
        if (e.system !== targetSys || String(e.year) !== String(it.year)) return false;
        if (isSet) return e.denomination === 'Set' && (e.label.toLowerCase().includes('mint set') || e.label.toLowerCase().includes('proof coin set') || it.title.toLowerCase().includes(e.shortLabel.toLowerCase()));
        return e.denomination.toLowerCase() === (it.denomination || '').toLowerCase() && it.title.toLowerCase().includes(e.shortLabel.toLowerCase().slice(0, 14));
      });
      if (match && !byKey[match.key].some((x) => x.uuid === it.uuid)) byKey[match.key].push(it);
    } else if (it.category === 'coin') {
      const match = entries.find(
        (e) =>
          (e.system === 'Decimal' || e.system === 'PreDecimal') &&
          e.denomination.toLowerCase() === (it.denomination || '').toLowerCase() &&
          String(e.year) === String(it.year) &&
          !e.isDistinctDesign &&
          (e.mintmark === 'None' || !it.mintmark || e.mintmark.toLowerCase().includes(it.mintmark.toLowerCase()))
      );
      if (match && !byKey[match.key].some((x) => x.uuid === it.uuid)) byKey[match.key].push(it);
    }
  }
  for (const k of Object.keys(byKey)) byKey[k].sort((a, b) => (b.gradeRank || 0) - (a.gradeRank || 0));
  return byKey;
}

async function renderChecklistView() {
  const allCatalog = await getLiveAuChecklist();
  const activeItems = (await db.items.toArray()).filter((i) => !i.isSold && !i.isUnprocessed);
  const ownedByKey = matchActiveOwnedForChecklist(activeItems, allCatalog);
  let entries = allCatalog.filter((e) => e.system === APP_STATE.auSystem);

  if (APP_STATE.auSearch.trim()) {
    const q = APP_STATE.auSearch.trim().toLowerCase();
    entries = entries.filter((e) => [e.label, e.year, e.denomination, e.mintmark, e.entryType].filter(Boolean).some((f) => String(f).toLowerCase().includes(q)));
  }
  if (APP_STATE.auStatusFilter === 'have') entries = entries.filter((e) => (ownedByKey[e.key] && ownedByKey[e.key].length) > 0);
  else if (APP_STATE.auStatusFilter === 'needed') entries = entries.filter((e) => !(ownedByKey[e.key] && ownedByKey[e.key].length));

  const denomOrder = APP_STATE.auSystem === 'Decimal'
    ? '1c,2c,5c,10c,20c,50c,$1,$2'.split(',')
    : APP_STATE.auSystem === 'Uncirculated'
    ? 'Set,20c,50c,$1,$2,$5'.split(',')
    : APP_STATE.auSystem === 'Proof'
    ? 'Set,50c,$1,$2,$5,$10,$20,$25'.split(',')
    : 'Halfpenny,Penny,Threepence,Sixpence,Shilling,Florin,Crown,Half Sovereign,Sovereign'.split(',');
  const allYearsForSystem = [...new Set(entries.map((e) => String(e.year)))].sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0));

  if (APP_STATE.auFilters.denominations.length) {
    entries = entries.filter((e) => APP_STATE.auFilters.denominations.includes(e.denomination));
  }
  if (APP_STATE.auFilters.decades.length) {
    entries = entries.filter((e) => {
      const dec = Math.floor((parseInt(e.year, 10) || 0) / 10) * 10 + 's';
      return APP_STATE.auFilters.decades.includes(dec);
    });
  }
  if (APP_STATE.auFilters.rarities.length) {
    entries = entries.filter((e) => {
      const cost = Number(e.priceAud || e.defaultPriceAud || 2);
      const bucket = e.entryType === 'error' ? 'Error' : cost >= 200 ? 'Key Date / Rare' : cost >= 20 ? 'Scarce' : 'Common';
      const matchesCommem = APP_STATE.auFilters.rarities.includes('Commemorative') && e.entryType === 'commemorative';
      return APP_STATE.auFilters.rarities.includes(bucket) || matchesCommem;
    });
  }

  if (APP_STATE.auGroupMode === 'denomination' && APP_STATE.auSelectedDenoms.length) {
    entries = entries.filter((e) => APP_STATE.auSelectedDenoms.includes(e.denomination));
  } else if (APP_STATE.auGroupMode === 'year' && APP_STATE.auSelectedYears.length) {
    entries = entries.filter((e) => APP_STATE.auSelectedYears.includes(String(e.year)));
  }
  const sortEntries = (arr) => [...arr].sort((a, b) => {
    const aOwned = ownedByKey[a.key] || [];
    const bOwned = ownedByKey[b.key] || [];
    if (APP_STATE.auSort === 'have_first') return (bOwned.length > 0 ? 1 : 0) - (aOwned.length > 0 ? 1 : 0);
    if (APP_STATE.auSort === 'needed_first') return (aOwned.length > 0 ? 1 : 0) - (bOwned.length > 0 ? 1 : 0);
    if (APP_STATE.auSort === 'cost_desc') return (bOwned.length ? 0 : Number(b.priceAud || 0)) - (aOwned.length ? 0 : Number(a.priceAud || 0));
    if (APP_STATE.auSort === 'value_desc') return (bOwned.length ? Number(bOwned[0].valueAud || 0) : 0) - (aOwned.length ? Number(aOwned[0].valueAud || 0) : 0);
    return APP_STATE.auGroupMode === 'year' ? denomOrder.indexOf(a.denomination) - denomOrder.indexOf(b.denomination) : (parseInt(a.year, 10) || 0) - (parseInt(b.year, 10) || 0);
  });
  
  const makeDenomCoinImg = (denom, cls) => {
    const meta = (AU_DENOMINATIONS[APP_STATE.auSystem] && AU_DENOMINATIONS[APP_STATE.auSystem].find((m) => m.id === denom)) || { color: '#cbd5e1', ring: '#94a3b8' };
    const fallback = buildCoinSvg({ denom, label: '', sub: '', color: meta.color, ring: meta.ring });
    const stdPath = typeof getStandardCoinAssetPath === 'function' ? getStandardCoinAssetPath(denom, 1980) : '';
    const img = el('img', { src: stdPath || fallback, className: cls });
    if (stdPath) img.onerror = () => { img.src = fallback; };
    return img;
  };

  const groups = [];
  if (APP_STATE.auGroupMode === 'denomination') {
    for (const d of denomOrder) {
      const groupItems = entries.filter((e) => e.denomination === d);
      if (!groupItems.length) continue;
      const meta = (AU_DENOMINATIONS[APP_STATE.auSystem] && AU_DENOMINATIONS[APP_STATE.auSystem].find((m) => m.id === d)) || { name: d };
      const allForDenom = allCatalog.filter((e) => e.system === APP_STATE.auSystem && e.denomination === d);
      const ownedCount = allForDenom.filter((e) => (ownedByKey[e.key] && ownedByKey[e.key].length) > 0).length;
      groups.push({ headerTitle: meta.name, headerSub: ownedCount + ' / ' + allForDenom.length + ' Owned (' + Math.round((ownedCount / Math.max(1, allForDenom.length)) * 100) + '%)', headerDenom: d, items: sortEntries(groupItems) });
    }
  } else {
    const years = [...new Set(entries.map((e) => e.year))].sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0));
    for (const y of years) {
      const groupItems = entries.filter((e) => e.year === y);
      const ownedCount = groupItems.filter((e) => (ownedByKey[e.key] && ownedByKey[e.key].length) > 0).length;
      const sysLabel = APP_STATE.auSystem === 'PreDecimal' ? 'Pre-Decimal' : (APP_STATE.auSystem === 'Uncirculated' ? 'UNC' : APP_STATE.auSystem);
      groups.push({ headerTitle: y + ' ' + sysLabel, headerSub: ownedCount + ' / ' + groupItems.length + ' Owned', headerDenom: '', items: sortEntries(groupItems) });
    }
  }


  let draftAuSearch = APP_STATE.auSearch;
  const runAuSearch = () => { APP_STATE.auSearch = draftAuSearch; renderApp(); };

  const selectorItems = APP_STATE.auGroupMode === 'denomination'
    ? denomOrder.map((d) => {
        const meta = (AU_DENOMINATIONS[APP_STATE.auSystem] && AU_DENOMINATIONS[APP_STATE.auSystem].find((m) => m.id === d)) || { color: '#cbd5e1', ring: '#94a3b8' };
        const isSel = APP_STATE.auSelectedDenoms.includes(d);
        return el('button', {
          className: 'shrink-0 flex flex-col items-center gap-1 px-2 py-1.5 rounded-xl border transition ' + (isSel ? 'bg-slate-900 text-white border-slate-900 shadow-xs' : 'bg-white text-slate-700 border-slate-200'),
          onclick: () => {
            const idx = APP_STATE.auSelectedDenoms.indexOf(d);
            if (idx >= 0) APP_STATE.auSelectedDenoms.splice(idx, 1); else APP_STATE.auSelectedDenoms.push(d);
            renderApp();
          }
        }, [
          makeDenomCoinImg(d, 'w-8 h-8 rounded-full coin-circle object-cover'),
          el('span', { className: 'text-[10px] font-bold whitespace-nowrap', text: ({ Halfpenny: '½d', Penny: '1d', Threepence: '3d', Sixpence: '6d', Shilling: '1s', Florin: '2s', Crown: '5s', 'Half Sovereign': '£½', Sovereign: '£1' }[d] || d) })
        ]);
      })
    : allYearsForSystem.map((yr) => {
        const isSel = APP_STATE.auSelectedYears.includes(yr);
        return el('button', {
          className: 'shrink-0 px-3 py-1.5 rounded-xl border text-xs font-bold transition ' + (isSel ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'),
          text: yr,
          onclick: () => {
            const idx = APP_STATE.auSelectedYears.indexOf(yr);
            if (idx >= 0) APP_STATE.auSelectedYears.splice(idx, 1); else APP_STATE.auSelectedYears.push(yr);
            renderApp();
          }
        });
      });
  const buildChecklistRowNode = (entry) => {
    const stock = ownedByKey.get ? ownedByKey.get(entry.key) : (ownedByKey[entry.key] || new Array());
    const isOwned = stock.length > 0;
    const isError = entry.entryType === 'error';
    const isMintmark = entry.entryType === 'mintmark' || (entry.mintmark && entry.mintmark !== 'None');
    const isComm = entry.entryType === 'commemorative';

    if (!APP_STATE.auShowPhotos) {
      if (isOwned) {
        const best = stock.at(0);
        const isManual = Boolean(best.isManualOnly);
        return el('div', { className: 'bg-white rounded-xl border border-emerald-200/80 px-3 py-2 flex items-center justify-between gap-2 shadow-2xs active:bg-slate-50 cursor-pointer', onclick: () => pushView({ screen: isManual ? 'auNeeded' : 'auStock', key: entry.key }) }, Array.of(
          el('div', { className: 'min-w-0 flex-1 flex items-center gap-1.5' }, Array.of(
            el('span', { className: 'w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] flex items-center justify-center shrink-0', text: '✓' }),
            el('span', { className: 'font-bold text-xs text-slate-900 truncate', text: entry.label }),
            isManual
              ? el('span', { className: 'text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0', text: 'Manual' })
              : el('span', { className: 'text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ' + getGradeBadgeClass(best.grade), text: best.grade })
          )),
          el('div', { className: 'flex items-center gap-1.5 shrink-0' }, Array.of(el('span', { className: 'font-extrabold text-xs text-slate-900', text: isManual ? 'Have' : formatMoney(best.valueAud) }), el('span', { className: 'text-slate-300 text-sm', text: '›' })))
        ));
      }
      return el('div', { className: 'bg-white rounded-xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 shadow-2xs active:bg-slate-50 cursor-pointer', onclick: () => pushView({ screen: 'auNeeded', key: entry.key }) }, Array.of(
        el('div', { className: 'min-w-0 flex-1 flex items-center gap-1.5' }, Array.of(
          el('span', { className: 'font-semibold text-xs text-slate-900 truncate', text: entry.label }),
          isError ? el('span', { className: 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 shrink-0', text: 'Error' }) : null,
          isMintmark ? el('span', { className: 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 shrink-0', text: 'MM' }) : null,
          isComm ? el('span', { className: 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0', text: 'Commem' }) : null
        )),
        el('div', { className: 'flex items-center gap-1.5 shrink-0' }, Array.of(el('span', { className: 'font-bold text-xs text-slate-700', text: formatMoney(entry.priceAud) }), el('span', { className: 'text-slate-300 text-sm', text: '›' })))
      ));
    }

    if (isOwned) {
      const best = stock.at(0);
      const isManual = Boolean(best.isManualOnly);
      return el('div', { className: 'bg-white rounded-2xl border border-emerald-200/80 p-2.5 flex items-center gap-3 shadow-xs active:bg-slate-50 cursor-pointer', onclick: () => pushView({ screen: isManual ? 'auNeeded' : 'auStock', key: entry.key }) }, Array.of(
        el('div', { className: 'w-12 h-12 shrink-0 coin-well ' + (entry.denomination === 'Set' ? 'rounded-xl' : 'rounded-full') + ' overflow-hidden' }, Array.of(imgEl(resolveListThumbnail(best) || entry.image, 'w-full h-full ' + (entry.denomination === 'Set' ? 'object-cover' : 'coin-circle')))),
        el('div', { className: 'min-w-0 flex-1' }, Array.of(
          el('div', { className: 'flex items-center gap-1.5' }, Array.of(el('span', { className: 'w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] flex items-center justify-center shrink-0', text: '✓' }), el('span', { className: 'font-bold text-xs text-slate-900 truncate', text: entry.label }))),
          isManual
            ? el('div', { className: 'text-[11px] text-emerald-700 font-medium mt-1', text: 'Manually marked as Have (Unlinked)' })
            : el('div', { className: 'text-[11px] text-slate-600 mt-1 flex items-center gap-1.5 flex-wrap' }, Array.of('Stock: ', el('b', { text: String(stock.length) }), ' • Best: ', el('span', { className: 'font-bold px-1.5 py-0.5 rounded border text-[10px] ' + getGradeBadgeClass(best.grade), text: best.grade })))
        )),
        el('div', { className: 'text-right shrink-0' }, Array.of(el('div', { className: 'font-extrabold text-xs text-slate-900', text: isManual ? 'Have' : formatMoney(best.valueAud) }), el('div', { className: 'text-[10px] text-blue-600 font-semibold', text: isManual ? 'Manage ›' : 'Stock ›' })))
      ));
    }
    return el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-2.5 flex items-center gap-3 shadow-xs active:bg-slate-50 cursor-pointer', onclick: () => pushView({ screen: 'auNeeded', key: entry.key }) }, Array.of(
      el('div', { className: 'w-12 h-12 shrink-0 coin-well ' + (entry.denomination === 'Set' ? 'rounded-xl' : 'rounded-full') + ' overflow-hidden opacity-90' }, Array.of(imgEl(entry.image, 'w-full h-full ' + (entry.denomination === 'Set' ? 'object-cover' : 'coin-circle'), entry.fallbackImage))),
      el('div', { className: 'min-w-0 flex-1' }, Array.of(
        el('div', { className: 'font-semibold text-xs text-slate-900 truncate', text: entry.label }),
        el('div', { className: 'text-[11px] text-slate-500 mt-0.5 truncate', text: entry.denomination + ' • Date: ' + entry.year + (entry.mintmark && entry.mintmark !== 'None' ? ' • MM: ' + entry.mintmark : '') }),
        el('div', { className: 'flex items-center gap-1 mt-1' }, Array.of(
          el('span', { className: 'text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600', text: 'Needed' }),
          isError ? el('span', { className: 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200', text: 'Error' }) : null,
          isMintmark ? el('span', { className: 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200', text: 'MM' }) : null,
          isComm ? el('span', { className: 'text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200', text: 'Commem' }) : null
        ))
      )),
      el('div', { className: 'text-right shrink-0 flex items-center gap-1.5' }, Array.of(el('div', {}, Array.of(el('div', { className: 'font-bold text-xs text-slate-800', text: formatMoney(entry.priceAud) }), el('div', { className: 'text-[10px] text-slate-400', text: 'Est. Cost' }))), el('span', { className: 'text-slate-300 text-sm', text: '›' })))
    ));
  };

  const auActiveFilterCount = APP_STATE.auFilters.denominations.length + APP_STATE.auFilters.decades.length + APP_STATE.auFilters.rarities.length;
  const searchInput = el('input', { type: 'text', value: draftAuSearch, placeholder: 'Search AU coins, years, mintmarks, errors...', className: 'w-full bg-white border border-slate-200 rounded-xl pl-3 pr-9 py-2 text-xs text-slate-900 shadow-2xs focus:outline-none focus:border-blue-500', oninput: (e) => { draftAuSearch = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); runAuSearch(); } } });
  const clearAuFiltersOnly = () => { APP_STATE.auSelectedDenoms = new Array(); APP_STATE.auSelectedYears = new Array(); APP_STATE.auFilters = { denominations: new Array(), decades: new Array(), rarities: new Array() }; renderApp(); };
  const switchAuTab = (nextSys) => {
    APP_STATE.auSystem = nextSys;
    APP_STATE.auSearch = '';
    APP_STATE.auSelectedDenoms = new Array();
    APP_STATE.auSelectedYears = new Array();
    APP_STATE.auFilters = { denominations: new Array(), decades: new Array(), rarities: new Array() };
    APP_STATE.auFilterDrawerOpen = false;
    renderApp();
  };

  const missingTextarea = el('textarea', {
    rows: 3,
    placeholder: 'Paste Numista/RAM URL(s) OR one coin per line:\ne.g. https://numista.com. 2022, $25, The Royal Ladies Silver Proof Set, Proof',
    className: 'w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500'
  });

  const groupNodes = new Array();
  for (const g of groups) {
    groupNodes.push(
      el('div', { className: 'bg-white rounded-2xl border border-slate-200 px-3 py-2 flex items-center gap-2.5 shadow-2xs mt-2' }, Array.of(
        g.headerImage ? el('div', { className: 'w-8 h-8 shrink-0 coin-well rounded-full overflow-hidden border border-slate-600' }, Array.of(imgEl(g.headerImage, 'w-full h-full coin-circle'))) : null,
        el('div', { className: 'min-w-0 flex-1' }, Array.of(el('div', { className: 'font-bold text-xs text-slate-900', text: g.headerTitle }), el('div', { className: 'text-[11px] text-slate-500', text: g.headerSub })))
      ))
    );
    for (const item of g.items) groupNodes.push(buildChecklistRowNode(item));
  }

  const auTabs = Array.of({ id: 'Decimal', label: 'Decimal' }, { id: 'Uncirculated', label: 'UNC' }, { id: 'Proof', label: 'Proof' }, { id: 'PreDecimal', label: 'Pre-Decimal' });
  return el('div', { className: 'space-y-2.5 pb-4' }, Array.of(
    el('div', { className: 'grid grid-cols-4 bg-white p-1 rounded-xl border border-slate-200 shadow-xs text-xs font-semibold' },
      auTabs.map((t) => el('button', { className: 'py-1.5 rounded-lg transition truncate px-1 ' + (APP_STATE.auSystem === t.id ? 'bg-slate-900 text-white' : 'text-slate-600'), text: t.label, onclick: () => switchAuTab(t.id) }))
    ),
    el('div', { className: 'flex items-center gap-1.5' }, Array.of(
      el('div', { className: 'relative flex-1 min-w-0' }, Array.of(searchInput, el('button', { 'aria-label': 'Search', className: 'absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg bg-slate-100 text-slate-700', text: '🔍', onclick: runAuSearch }))),
      el('button', { className: 'shrink-0 px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-blue-600 text-xs font-semibold shadow-2xs active:bg-blue-50', text: '+ Add', onclick: () => { APP_STATE.auAddMissingOpen = !APP_STATE.auAddMissingOpen; renderApp(); } })
    )),
    APP_STATE.auAddMissingOpen
      ? el('div', { className: 'bg-white rounded-2xl border border-blue-200 p-3 shadow-md space-y-2' }, Array.of(
          el('div', { className: 'grid grid-cols-3 items-center' }, Array.of(
            el('span', { className: 'font-bold text-xs text-slate-900 uppercase tracking-wider text-left col-span-2', text: 'Add Missing AU Coins' }),
            el('button', { className: 'text-xs font-bold text-rose-600 text-right', text: 'Close ✕', onclick: () => { APP_STATE.auAddMissingOpen = false; renderApp(); } })
          )),
          missingTextarea,
          el('div', { className: 'grid grid-cols-2 gap-2' }, Array.of(
            el('button', { className: 'py-2 rounded-xl bg-blue-600 text-white text-xs font-bold shadow-xs active:opacity-90', text: '✨ Add & Fetch AI Specs', onclick: () => parseAndAddMissingAuCoins(missingTextarea.value, true) }),
            el('button', { className: 'py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs font-semibold', text: '+ Add Offline Only', onclick: () => parseAndAddMissingAuCoins(missingTextarea.value, false) })
          ))
        ))
      : null,
    el('div', { className: 'flex items-center justify-between gap-1' }, Array.of(
      el('button', { className: 'px-2 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-semibold text-slate-800 shrink-0', text: APP_STATE.auShowPhotos ? '☰ Compact' : '🖼️ Photos', onclick: () => { APP_STATE.auShowPhotos = !APP_STATE.auShowPhotos; renderApp(); } }),
      el('div', { className: 'flex gap-0.5 bg-white p-0.5 rounded-xl border border-slate-200' }, Array.of({ id: 'all', label: 'All' }, { id: 'have', label: 'Have' }, { id: 'needed', label: 'Needed' }).map((st) => el('button', { className: 'px-2 py-1 rounded-lg text-[11px] font-semibold transition ' + (APP_STATE.auStatusFilter === st.id ? 'bg-slate-900 text-white' : 'text-slate-600'), text: st.label, onclick: () => { APP_STATE.auStatusFilter = st.id; renderApp(); } }))),
      el('button', { className: 'px-2 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-semibold text-slate-800 shrink-0', text: 'Filters' + (auActiveFilterCount ? ' (' + auActiveFilterCount + ')' : ''), onclick: () => { APP_STATE.auFilterDrawerOpen = !APP_STATE.auFilterDrawerOpen; renderApp(); } })
    )),
    APP_STATE.auFilterDrawerOpen
      ? el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3 shadow-md space-y-2.5' }, Array.of(
          el('div', { className: 'grid grid-cols-3 items-center' }, Array.of(
            el('span', { className: 'font-bold text-xs text-slate-900 uppercase tracking-wider text-left', text: 'FILTERS' }),
            el('button', { className: 'text-xs font-semibold text-blue-600 text-center', text: 'Clear All', onclick: clearAuFiltersOnly }),
            el('button', { className: 'text-xs font-bold text-rose-600 text-right', text: 'Close ✕', onclick: () => { APP_STATE.auFilterDrawerOpen = false; renderApp(); } })
          )),
          el('div', {}, Array.of(
            el('div', { className: 'text-[11px] font-semibold text-slate-500 mb-1', text: 'Denomination' }),
            el('div', { className: 'flex flex-wrap gap-1' }, denomOrder.map((d) => {
              const on = APP_STATE.auFilters.denominations.includes(d);
              return el('button', { className: 'px-2 py-1 rounded-lg text-[11px] font-semibold border ' + (on ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200'), text: d, onclick: () => { const arr = APP_STATE.auFilters.denominations; const i = arr.indexOf(d); if (i >= 0) arr.splice(i, 1); else arr.push(d); renderApp(); } });
            }))
          )),
          el('div', {}, Array.of(
            el('div', { className: 'text-[11px] font-semibold text-slate-500 mb-1', text: 'Date / Decade' }),
            el('div', { className: 'flex flex-wrap gap-1' }, (APP_STATE.auSystem === 'PreDecimal' ? '1900s,1910s,1920s,1930s,1940s,1950s,1960s'.split(',') : '1960s,1970s,1980s,1990s,2000s,2010s,2020s'.split(',')).map((dec) => {
              const on = APP_STATE.auFilters.decades.includes(dec);
              return el('button', { className: 'px-2 py-1 rounded-lg text-[11px] font-semibold border ' + (on ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200'), text: dec, onclick: () => { const arr = APP_STATE.auFilters.decades; const i = arr.indexOf(dec); if (i >= 0) arr.splice(i, 1); else arr.push(dec); renderApp(); } });
            }))
          )),
          el('div', {}, Array.of(
            el('div', { className: 'text-[11px] font-semibold text-slate-500 mb-1', text: 'Rarity & Type' }),
            el('div', { className: 'flex flex-wrap gap-1' }, Array.of({ id: 'Common', label: 'Common' }, { id: 'Scarce', label: 'Scarce' }, { id: 'Rare', label: 'Key Date / Rare' }, { id: 'Commemorative', label: 'Commemorative' }, { id: 'Error', label: 'Error' }).map((rt) => {
              const on = APP_STATE.auFilters.rarities.includes(rt.id);
              return el('button', { className: 'px-2 py-1 rounded-lg text-[11px] font-semibold border ' + (on ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200'), text: rt.label, onclick: () => { const arr = APP_STATE.auFilters.rarities; const i = arr.indexOf(rt.id); if (i >= 0) arr.splice(i, 1); else arr.push(rt.id); renderApp(); } });
            }))
          ))
        ))
      : null,
    el('div', { className: 'grid grid-cols-2 gap-1.5' }, [
      el('select', { className: 'bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs', onchange: (e) => { APP_STATE.auGroupMode = e.target.value; renderApp(); } }, [
        el('option', { value: 'denomination', selected: APP_STATE.auGroupMode === 'denomination', text: 'Group: By Denomination' }),
        el('option', { value: 'year', selected: APP_STATE.auGroupMode === 'year', text: 'Group: By Year' })
      ]),
      el('select', { className: 'bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs', onchange: (e) => { APP_STATE.auSort = e.target.value; renderApp(); } }, [
        el('option', { value: 'default', selected: APP_STATE.auSort === 'default', text: 'Sort: Default Order' }),
        el('option', { value: 'have_first', selected: APP_STATE.auSort === 'have_first', text: 'Sort: Have First' }),
        el('option', { value: 'needed_first', selected: APP_STATE.auSort === 'needed_first', text: 'Sort: Needed First' }),
        el('option', { value: 'cost_desc', selected: APP_STATE.auSort === 'cost_desc', text: 'Sort: Purchase Cost' }),
        el('option', { value: 'value_desc', selected: APP_STATE.auSort === 'value_desc', text: 'Sort: Owned Value' })
      ])
    ]),
    el('div', { className: 'flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5' }, [
      (APP_STATE.auSelectedDenoms.length || APP_STATE.auSelectedYears.length)
        ? el('button', { className: 'shrink-0 px-2.5 py-1.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold', text: 'All', onclick: () => { APP_STATE.auSelectedDenoms = []; APP_STATE.auSelectedYears = []; renderApp(); } })
        : null,
      ...selectorItems
    ]),
    el('div', { className: 'space-y-4 pt-1' }, groups.map((g) => el('div', { className: 'space-y-2' }, [
      el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-2.5 shadow-xs' }, [
        g.headerDenom ? makeDenomCoinImg(g.headerDenom, 'w-10 h-10 shrink-0 rounded-full coin-circle object-cover') : null,
        el('div', { className: 'min-w-0' }, [el('div', { className: 'font-bold text-xs text-slate-900 truncate', text: g.headerTitle }), el('div', { className: 'text-[11px] text-slate-500', text: g.headerSub })])
      ]),
      el('div', { className: 'space-y-2' }, g.items.map(buildChecklistRowNode))
    ])))
  ));
}

async function unmarkDeletedAuEntriesByLabel(labelStr) {
  const targetLow = String(labelStr || '').trim().toLowerCase();
  if (!targetLow) return;
  const rawDel = await getSetting('deletedAuKeys', new Array());
  const delArr = Array.isArray(rawDel) ? rawDel : new Array();
  if (!delArr.length) return;
  const catalogList = typeof AU_CATALOG !== 'undefined' ? AU_CATALOG : new Array();
  const matchingKeys = new Set(
    catalogList
      .filter((c) => c.label.toLowerCase() === targetLow || c.shortLabel.toLowerCase() === targetLow)
      .map((c) => c.key)
  );
  const nextDel = delArr.filter((k) => !matchingKeys.has(k));
  if (nextDel.length !== delArr.length) await setSetting('deletedAuKeys', nextDel);
}

async function parseAndAddMissingAuCoins(rawText, fetchAiSpecs) {
  const lines = String(rawText || '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return showToast('Enter at least one URL or coin line first.');

  for (const l of lines) {
    if (!/^https?:\/\//i.test(l)) {
      const cleanProbe = l.split('|').join(' ').split(',').join(' ').replace(/\s+/g, ' ').trim();
      await unmarkDeletedAuEntriesByLabel(cleanProbe);
    }
  }

  const allCatalog = await getLiveAuChecklist();
  const existingLabels = new Set(allCatalog.map((c) => c.label.toLowerCase()));
  const denomTokens = 'Half Sovereign,Sovereign,Halfpenny,Penny,Threepence,Sixpence,Shilling,Florin,Crown,$25,$20,$10,$5,$2,$1,50c,20c,10c,5c,2c,1c'.split(',');
  const newRows = new Array();
  const textRows = new Array();
  const now = new Date().toISOString();
  let importedFromUrl = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines.at(i);
    if (/^https?:\/\//i.test(line)) {
      try {
        showToast('Importing coin details from URL (' + (i + 1) + '/' + lines.length + ')...', 12000);
        const info = await aiImportAuCoinFromUrl(line);
        const label = String(info.label || '').trim();
        if (!label) continue;
        await unmarkDeletedAuEntriesByLabel(label);
        if (existingLabels.has(label.toLowerCase())) {
          const dup = allCatalog.find((c) => c.label.toLowerCase() === label.toLowerCase());
          if (dup && lines.length === 1) {
            APP_STATE.auAddMissingOpen = false;
            APP_STATE.auSystem = dup.system;
            showToast('Already in AU List — opening page');
            pushView({ screen: 'auNeeded', key: dup.key });
            return;
          }
          continue;
        }
        const sys = Array.of('Decimal', 'PreDecimal', 'Uncirculated', 'Proof').includes(info.system) ? info.system : 'Decimal';
        const denom = info.denomination || '50c';
        const yr = String(info.year || new Date().getFullYear());
        const eType = info.entryType || 'error';
        const slug = label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 28) + '_' + Date.now() + '_' + i;
        const svgImg = buildCoinSvg({ denom, label: yr, sub: label, badge: eType === 'error' ? 'ERROR' : (sys === 'Proof' ? 'PROOF' : 'SPECIAL') });
        const cleanComp = String(info.composition || '').replace(/\s*\(<\$50\s*Face\)/ig, '').trim();
        newRows.push({
          key: 'AU_URL_' + slug,
          system: sys,
          denomination: denom,
          year: yr,
          mintmark: info.mintmark || 'None',
          label,
          shortLabel: label,
          entryType: eType,
          isDistinctDesign: true,
          priceAud: Number(info.priceAud) || 25,
          uncPriceAud: Number(info.uncPriceAud) || 60,
          mintage: info.mintage || '',
          composition: cleanComp,
          designer: info.designer || '',
          howToSpot: info.howToSpot || '',
          detailPhotos: new Array(),
          image: svgImg,
          fallbackImage: svgImg,
          isCustomScanned: true,
          updatedAt: now
        });
        importedFromUrl = true;
      } catch (err) {
        showToast(err.message || 'Could not import URL.');
      }
      continue;
    }

    const yrMatch = line.match(/\b(19\d{2}(?:-\d{2})?|20\d{2})\b/);
    const year = yrMatch ? yrMatch.at(0) : String(new Date().getFullYear());
    const isProof = /\bproof\b/i.test(line);
    const isUnc = /\b(unc|uncirculated)\b/i.test(line);
    let denom = 'Set';
    for (const dt of denomTokens) {
      const esc = dt.replace('$', '\\$');
      if (new RegExp('(?:^|[\\s,|])' + esc + '(?:$|[\\s,|])', 'i').test(line)) { denom = dt; break; }
    }
    const isPreDec = new Set('Halfpenny,Penny,Threepence,Sixpence,Shilling,Florin,Crown,Half Sovereign,Sovereign'.split(',')).has(denom);
    const system = isProof ? 'Proof' : (isUnc ? 'Uncirculated' : ((Number(year.slice(0, 4)) < 1966 || isPreDec) ? 'PreDecimal' : 'Decimal'));
    const cleanTitle = line.split('|').join(' ').split(',').join(' ').replace(/\s+/g, ' ').trim();
    if (existingLabels.has(cleanTitle.toLowerCase())) continue;

    const slug = cleanTitle.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 28) + '_' + Date.now() + '_' + i;
    const stdImg = (system === 'Decimal' || system === 'PreDecimal') && denom !== 'Set' ? getStandardCoinAssetPath(denom, year) : '';
    const svgImg = buildCoinSvg({ denom, label: year, sub: cleanTitle, badge: isProof ? 'PROOF' : (isUnc ? 'UNC' : 'CUSTOM') });

    const rowObj = {
      key: 'AU_CUSTOM_' + slug, system, denomination: denom, year, mintmark: 'None',
      label: cleanTitle, shortLabel: cleanTitle, entryType: isProof ? 'proof' : (isUnc ? 'uncirculated' : 'commemorative'),
      isDistinctDesign: !stdImg, priceAud: 15, uncPriceAud: 30, mintage: '', composition: '', designer: '',
      howToSpot: '', detailPhotos: new Array(), image: stdImg || svgImg, fallbackImage: svgImg, isCustomScanned: true, updatedAt: now
    };
    textRows.push(rowObj);
    newRows.push(rowObj);
  }

  if (!newRows.length) {
    APP_STATE.auAddMissingOpen = false;
    renderApp();
    return showToast('No new coin entries were added.');
  }

  try {
    if (fetchAiSpecs && textRows.length) {
      const enriched = await aiEnrichCustomAuEntries(textRows, (msg) => showToast(msg, 10000));
      for (const row of textRows) {
        const hit = enriched.find((x) => x.key === row.key);
        if (hit) {
          Object.assign(row, {
            mintage: hit.mintage || '',
            composition: String(hit.composition || '').replace(/\s*\(<\$50\s*Face\)/ig, '').trim(),
            designer: hit.designer || '',
            priceAud: Number(hit.priceAud) || 15,
            uncPriceAud: Number(hit.uncPriceAud) || 30,
            howToSpot: hit.howToSpot || ''
          });
        }
      }
    }
    await db.auChecklist.bulkPut(newRows);
    APP_STATE.auAddMissingOpen = false;
    APP_STATE.auSystem = newRows.at(0).system;
    showToast('Added ' + newRows.length + ' coin(s) to ' + newRows.at(0).system + '!');
    if (importedFromUrl && newRows.length === 1) {
      pushView({ screen: 'auNeeded', key: newRows.at(0).key });
    } else {
      renderApp();
    }
  } catch (_) {
    await db.auChecklist.bulkPut(newRows);
    APP_STATE.auAddMissingOpen = false;
    showToast('Added ' + newRows.length + ' coin(s) offline');
    renderApp();
  }
}

function computeTinyImageSignature(img) {
  try {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    const lum = new Array();
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const v = (data[i] + data[i + 1] + data[i + 2]) / 3;
      lum.push(v);
      sum += v;
    }
    const avg = sum / lum.length;
    return lum.map((v) => (v >= avg ? '1' : '0')).join('');
  } catch (_) {
    return '';
  }
}

function areImageSignaturesSimilar(sigA, sigB) {
  if (!sigA || !sigB || sigA.length !== sigB.length) return false;
  let diff = 0;
  for (let i = 0; i < sigA.length; i++) {
    if (sigA.charAt(i) !== sigB.charAt(i)) diff++;
  }
  return diff <= 14;
}

async function filterValidRealImageUrls(urls, contextLabel = '') {
  const rawList = Array.isArray(urls) ? urls : new Array();
  const candidates = rawList.filter(
    (u) => typeof u === 'string' && u.startsWith('http') && !/wikipedia\.org|wikimedia\.org/i.test(u)
  );
  if (typeof logDebug === 'function' && (rawList.length || contextLabel)) {
    await logDebug('IMG_PROBE', (contextLabel ? contextLabel + ' | ' : '') + 'raw=' + rawList.length + ' validCandidates=' + candidates.length, rawList.slice(0, 3));
  }
  if (!candidates.length) return new Array();
  const probed = await Promise.all(
    candidates.map(
      (url) =>
        new Promise((resolve) => {
          const probe = new Image();
          probe.crossOrigin = 'anonymous';
          const timer = setTimeout(() => { probe.src = ''; resolve({ url, ok: false, reason: 'timeout', sig: '' }); }, 7000);
          probe.onload = () => {
            clearTimeout(timer);
            const ok = probe.naturalWidth > 40 && probe.naturalHeight > 40;
            const sig = ok ? computeTinyImageSignature(probe) : '';
            resolve({ url, ok, reason: probe.naturalWidth + 'x' + probe.naturalHeight, sig });
          };
          probe.onerror = () => {
            clearTimeout(timer);
            const retryProbe = new Image();
            const timer2 = setTimeout(() => { retryProbe.src = ''; resolve({ url, ok: false, reason: 'timeout', sig: '' }); }, 6000);
            retryProbe.onload = () => {
              clearTimeout(timer2);
              const ok = retryProbe.naturalWidth > 40 && retryProbe.naturalHeight > 40;
              resolve({ url, ok, reason: retryProbe.naturalWidth + 'x' + retryProbe.naturalHeight, sig: '' });
            };
            retryProbe.onerror = () => {
              clearTimeout(timer2);
              resolve({ url, ok: false, reason: 'onerror', sig: '' });
            };
            retryProbe.src = url;
          };
          probe.src = url;
        })
    )
  );

  const allowSimilar = /set/i.test(contextLabel);
  const uniqueUrls = new Array();
  const seenSigs = new Array();
  for (const p of probed) {
    if (!p.ok) continue;
    if (uniqueUrls.includes(p.url)) continue;
    if (!allowSimilar && p.sig && seenSigs.some((s) => areImageSignaturesSimilar(s, p.sig))) {
      p.reason += ':DUP_SKIPPED';
      continue;
    }
    if (p.sig) seenSigs.push(p.sig);
    uniqueUrls.push(p.url);
  }

  if (typeof logDebug === 'function') {
    await logDebug('IMG_RES', (contextLabel ? contextLabel + ' | ' : '') + probed.map((p) => (p.ok ? 'OK(' + p.reason + '):' : 'FAIL(' + p.reason + '):') + p.url).join(' ; '));
  }
  return uniqueUrls;
}

async function renderAuNeededDetailView(key) {
  const catalog = await getLiveAuChecklist();
  const entry = catalog.find((c) => c.key === key);
  if (!entry) return el('div', { className: 'p-4 text-xs text-slate-500', text: 'Coin entry not found.' });

  const titleEl = el('h1', { className: 'font-extrabold text-base text-slate-900 leading-tight cursor-pointer select-text', text: entry.label });
  const auSearchLabel = /^australian?\b/i.test(entry.label) ? entry.label : 'Australian ' + entry.label;
  attachTitleTapAndSearch(titleEl, auSearchLabel);
  const existingRealPhotos = (Array.isArray(entry.detailPhotos) ? entry.detailPhotos : new Array()).filter(
    (u) => typeof u === 'string' && (u.startsWith('http') || u.startsWith('data:image/')) && !/wikipedia\.org|wikimedia\.org/i.test(u)
  );
  const heroIsRect = entry.denomination === 'Set' && entry.image && (entry.image.startsWith('http') || entry.image.startsWith('data:image/'));

  const root = el('div', { className: 'space-y-3 pb-4' }, Array.of(
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-4 shadow-xs text-center space-y-2' }, Array.of(
      el('div', {
        className: (heroIsRect ? 'w-52 h-40 rounded-2xl' : 'w-44 h-44 rounded-full') + ' mx-auto coin-well overflow-hidden border-2 border-slate-600 shadow-inner cursor-zoom-in',
        onclick: () => openPhotoInspector(entry.image, entry.label)
      }, Array.of(imgEl(entry.image, 'w-full h-full ' + (heroIsRect ? 'object-contain' : 'coin-circle'), entry.fallbackImage))),
      titleEl,
      el('div', { className: 'text-xs text-slate-500', text: (entry.system === 'PreDecimal' ? 'Pre-Decimal' : entry.system) + ' • ' + entry.denomination + ' • Year: ' + entry.year + (entry.mintmark && entry.mintmark !== 'None' ? ' • Mint: ' + entry.mintmark : '') }),
      el('div', { className: 'text-[10px] text-slate-400', text: 'Tap title to copy • Double-tap to Google search' })
    )),
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2.5' }, Array.of(
      el('div', { className: 'flex items-center justify-between' }, Array.of(
        el('span', { className: 'text-xs font-bold text-slate-900', text: 'Estimated Purchase Cost (AUD)' }),
        el('button', {
          className: 'px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold active:bg-blue-100',
          text: '✏️ Edit',
          onclick: () => pushView({ screen: 'editAuEntry', key: entry.key })
        })
      )),
      el('div', { className: 'grid grid-cols-2 gap-2' }, Array.of(
        el('div', { className: 'bg-slate-50 rounded-xl p-2.5 border border-slate-100' }, Array.of(el('div', { className: 'text-[10px] text-slate-400', text: 'Circulated / Mid-Grade' }), el('div', { className: 'font-extrabold text-sm text-slate-900', text: formatMoney(entry.priceAud) }))),
        el('div', { className: 'bg-slate-50 rounded-xl p-2.5 border border-slate-100' }, Array.of(el('div', { className: 'text-[10px] text-slate-400', text: 'UNC / Proof Grade' }), el('div', { className: 'font-extrabold text-sm text-emerald-700', text: formatMoney(entry.uncPriceAud || entry.priceAud * 3) })))
      )),
      el('div', { className: 'text-xs text-slate-600 space-y-1 pt-1 border-t border-slate-100' }, Array.of(
        el('div', {}, Array.of(el('span', { className: 'text-slate-400', text: 'Mintage: ' }), el('b', { text: entry.mintage || 'Tap ✏️ Edit → ✨ AI Specs to load' }))),
        el('div', {}, Array.of(el('span', { className: 'text-slate-400', text: 'Composition: ' }), el('b', { text: entry.composition || 'Standard' }))),
        entry.designer ? el('div', {}, Array.of(el('span', { className: 'text-slate-400', text: 'Designer: ' }), el('b', { text: entry.designer }))) : null
      ))
    ))
  ));

  const addPhotoUrlInput = el('input', {
    type: 'url',
    placeholder: 'Paste image URL (https://...) to save locally...',
    className: 'flex-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500'
  });

  const handleAddManualPhotoUrl = async () => {
    const rawUrl = addPhotoUrlInput.value.trim();
    if (!rawUrl || !rawUrl.startsWith('http')) {
      return showToast('Enter a valid image URL starting with https://');
    }
    try {
      showToast('Downloading & saving image locally...', 8000);
      await ensureMigrationsLoaded();
      const localDataUrl = await downloadAndCompressAuImageUrl(rawUrl);
      if (!localDataUrl) {
        return showToast('Could not download image from that URL (blocked or invalid).');
      }
      const merged = Array.from(new Set(Array.of(...existingRealPhotos, localDataUrl)));
      const nextHero = existingRealPhotos.length ? entry.image : merged.at(0);
      if (db.auChecklist) {
        await db.auChecklist.put({
          ...entry,
          detailPhotos: merged,
          image: nextHero,
          updatedAt: new Date().toISOString()
        });
      }
      addPhotoUrlInput.value = '';
      showToast('Photo saved offline!');
      renderApp();
    } catch (err) {
      showToast(err.message || 'Could not save image.');
    }
  };

  const photoCardChildren = Array.of(
    el('div', { className: 'text-xs font-bold text-slate-900', text: '🔍 Reference Photos (Tap to Zoom)' })
  );
  if (existingRealPhotos.length) {
    photoCardChildren.push(
      el('div', { className: 'grid grid-cols-2 gap-2' }, existingRealPhotos.map((url, idx) => {
        const isMain = entry.image === url;
        const thumbNode = el('img', { src: url, className: 'w-full h-full object-contain' });
        const cardWrap = el('div', { className: 'flex flex-col gap-1' }, Array.of(
          el('div', {
            className: 'relative aspect-square coin-well rounded-xl overflow-hidden border-2 ' + (isMain ? 'border-amber-400' : 'border-slate-600') + ' cursor-zoom-in',
            onclick: () => openPhotoInspector(url, entry.label + ' Photo ' + (idx + 1))
          }, Array.of(
            thumbNode,
            el('button', {
              className: 'absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-rose-600 text-white text-xs font-bold flex items-center justify-center shadow-md active:scale-90',
              text: '✕',
              ariaLabel: 'Delete reference photo',
              onclick: async (e) => {
                e.stopPropagation();
                if (!window.confirm('Remove this reference photo?')) return;
                const remaining = existingRealPhotos.filter((_, i) => i !== idx);
                const nextHero = remaining.length ? remaining.at(0) : (entry.fallbackImage || entry.image);
                if (db.auChecklist) {
                  await db.auChecklist.put({ ...entry, detailPhotos: remaining, image: nextHero, updatedAt: new Date().toISOString() });
                }
                showToast('Reference photo removed');
                renderApp();
              }
            })
          )),
          el('button', {
            className: 'w-full py-1 rounded-lg text-[10px] font-bold border transition ' + (isMain ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-slate-100 text-slate-700 border-slate-200 active:bg-slate-200'),
            text: isMain ? '✓ Main Photo' : 'Use as Main',
            onclick: async () => {
              if (db.auChecklist) {
                await db.auChecklist.put({ ...entry, image: url, updatedAt: new Date().toISOString() });
              }
              showToast('Updated AU List display photo');
              renderApp();
            }
          })
        ));
        thumbNode.onerror = () => { cardWrap.remove(); };
        return cardWrap;
      }))
    );
  }

  photoCardChildren.push(
    el('div', { className: 'flex gap-1.5 pt-1' }, Array.of(
      addPhotoUrlInput,
      el('button', {
        className: 'px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-bold shrink-0 active:scale-95',
        text: '+ Add',
        onclick: handleAddManualPhotoUrl
      })
    ))
  );

  root.appendChild(
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2' }, photoCardChildren)
  );

  if (entry.howToSpot) {
    root.appendChild(el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2' }, [el('div', { className: 'text-xs font-bold text-slate-900', text: '👁️ Identification & Error Guide' }), el('p', { className: 'text-xs text-slate-600 leading-relaxed', text: entry.howToSpot })]));
  }

  const targetYr = parseInt(entry.year, 10) || 0;
  const candidates = (await db.items.toArray()).filter((i) => !i.isSold && !i.isUnprocessed).sort((a, b) => {
    const ya = parseInt(a.year, 10) || 99999;
    const yb = parseInt(b.year, 10) || 99999;
    const aSame = targetYr > 0 && ya === targetYr ? 0 : 1;
    const bSame = targetYr > 0 && yb === targetYr ? 0 : 1;
    if (aSame !== bSame) return aSame - bSame;
    if (ya !== yb) return ya - yb;
    return String(a.title || '').localeCompare(String(b.title || ''));
  });
  let selectedLink = entry.linkedItemUuid || '';
  const linkSelect = el('select', { className: 'w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs text-slate-900', onchange: (e) => { selectedLink = e.target.value; } }, [
    el('option', { value: '', selected: !selectedLink, text: 'No linked item (Mark as Have only)' }),
    ...candidates.map((it) => el('option', { value: it.uuid, selected: selectedLink === it.uuid, text: it.title + (it.grade ? ' (' + it.grade + ')' : '') }))
  ]);

  root.appendChild(
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2.5' }, [
      el('div', { className: 'text-xs font-bold text-slate-900', text: 'Collection Status & Optional Link' }),
      el('p', { className: 'text-[11px] text-slate-500', text: 'Tick this off your needed list manually, or link it to an item in your collection (such as a PNC, Mint Set, or carded release).' }),
      linkSelect,
      el('div', { className: 'grid ' + (entry.manualHave || entry.linkedItemUuid ? 'grid-cols-2' : 'grid-cols-1') + ' gap-2' }, [
        el('button', {
          className: 'py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-xs active:opacity-90',
          text: selectedLink ? '✓ Save Link & Mark Have' : '✓ Mark as Have',
          onclick: async () => { if (db.auChecklist) await db.auChecklist.put({ ...entry, manualHave: true, linkedItemUuid: selectedLink, updatedAt: new Date().toISOString() }); showToast(selectedLink ? 'Linked to collection item!' : 'Marked as Have!'); popView(); }
        }),
        (entry.manualHave || entry.linkedItemUuid)
          ? el('button', { className: 'py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold', text: '✕ Unmark Have', onclick: async () => { if (db.auChecklist) await db.auChecklist.put({ ...entry, manualHave: false, linkedItemUuid: '', updatedAt: new Date().toISOString() }); showToast('Returned to Needed list'); popView(); } })
          : null
      ])
    ]),
    el('div', { className: 'pt-1' }, Array.of(
      el('button', {
        className: 'w-full py-2.5 rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold active:bg-rose-100 transition',
        text: '🗑️ Delete from AU List',
        onclick: async () => {
          if (!window.confirm('Delete "' + entry.label + '" from your AU List?')) return;
          if (db.auChecklist) await db.auChecklist.delete(entry.key);
          const rawDel = await getSetting('deletedAuKeys', new Array());
          const delArr = Array.isArray(rawDel) ? rawDel : new Array();
          if (!delArr.includes(entry.key)) {
            delArr.push(entry.key);
            await setSetting('deletedAuKeys', delArr);
          }
          showToast('Deleted from AU List');
          popView();
        }
      })
    ))
  );
  return root;
}

async function renderEditAuEntryView(key) {
  const catalog = await getLiveAuChecklist();
  const entry = catalog.find((c) => c.key === key);
  if (!entry) return el('div', { className: 'bg-white rounded-2xl p-6 text-center text-xs text-slate-500', text: 'Entry not found.' });

  const catOrig = (typeof AU_CATALOG_MAP !== 'undefined' && AU_CATALOG_MAP[entry.key]) ? AU_CATALOG_MAP[entry.key] : entry;
  const origInfoText = entry.originalCatalogInfo || Array.of(
    'Key: ' + entry.key,
    'Title: ' + (catOrig.label || entry.label),
    'System: ' + (catOrig.system || entry.system) + ' | Denom: ' + (catOrig.denomination || entry.denomination) + ' | Year: ' + (catOrig.year || entry.year),
    'Mintmark: ' + (catOrig.mintmark || entry.mintmark || 'None') + ' | Composition: ' + (catOrig.composition || entry.composition || 'Standard'),
    'Mintage: ' + (catOrig.mintage || 'Unknown') + ' | Est. Mid/UNC (USD): $' + (Number(catOrig.priceAud) || 0) + ' / $' + (Number(catOrig.uncPriceAud) || 0)
  ).join('\n');

  const draft = {
    label: entry.label || '',
    system: entry.system || 'Decimal',
    denomination: entry.denomination || '',
    year: String(entry.year || ''),
    mintmark: entry.mintmark || 'None',
    entryType: entry.entryType || 'standard',
    mintage: entry.mintage || '',
    composition: entry.composition || '',
    designer: entry.designer || '',
    priceAud: String(Number(entry.priceAud) || 0),
    uncPriceAud: String(Number(entry.uncPriceAud) || 0),
    howToSpot: entry.howToSpot || '',
    aiNotes: entry.aiNotes || ''
  };
  let aiNotesManuallyEdited = false;

  const mkInput = (k, type = 'text', placeholder = '') => el('input', {
    type,
    value: draft[k],
    placeholder,
    className: 'w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500',
    oninput: (e) => { draft[k] = e.target.value; }
  });

  const sysSelect = el('select', {
    className: 'w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-900',
    onchange: (e) => { draft.system = e.target.value; }
  }, Array.of('Decimal', 'PreDecimal', 'Uncirculated', 'Proof').map((s) => el('option', { value: s, selected: draft.system === s, text: s === 'PreDecimal' ? 'Pre-Decimal' : s })));

  const typeSelect = el('select', {
    className: 'w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-900',
    onchange: (e) => { draft.entryType = e.target.value; }
  }, Array.of('standard', 'commemorative', 'mintmark', 'error', 'uncirculated', 'proof').map((t) => el('option', { value: t, selected: draft.entryType === t, text: t.charAt(0).toUpperCase() + t.slice(1) })));

  const guideArea = el('textarea', {
    rows: 3,
    placeholder: 'Identification & mintmark/error spot guide...',
    className: 'w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500',
    text: draft.howToSpot,
    oninput: (e) => { draft.howToSpot = e.target.value; }
  });

  const aiNotesArea = el('textarea', {
    rows: 3,
    placeholder: 'Automatically records manual edits, or type direct facts/instructions for ✨ AI Specs...',
    className: 'w-full bg-amber-50/70 border border-amber-300 rounded-xl p-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:border-amber-500',
    text: draft.aiNotes,
    oninput: (e) => { draft.aiNotes = e.target.value; aiNotesManuallyEdited = true; }
  });

  const origArea = el('textarea', {
    rows: 4,
    readonly: true,
    disabled: true,
    className: 'w-full bg-slate-100 border border-slate-200 rounded-xl p-2.5 text-[11px] font-mono text-slate-600 select-text cursor-not-allowed',
    text: origInfoText
  });
  const buildUpdatedEntry = () => {
    const changes = new Array();
    if (draft.label.trim() !== (entry.label || '')) changes.push('Title: ' + draft.label.trim());
    if (draft.system !== (entry.system || 'Decimal')) changes.push('System: ' + draft.system);
    if (draft.denomination.trim() !== (entry.denomination || '')) changes.push('Denom: ' + draft.denomination.trim());
    if (draft.year.trim() !== String(entry.year || '')) changes.push('Year: ' + draft.year.trim());
    if (draft.mintmark.trim() !== (entry.mintmark || 'None')) changes.push('Mintmark: ' + (draft.mintmark.trim() || 'None'));
    if (draft.mintage.trim() !== (entry.mintage || '')) changes.push('Mintage: ' + draft.mintage.trim());
    if (draft.composition.trim() !== (entry.composition || '')) changes.push('Composition: ' + draft.composition.trim());
    if (draft.designer.trim() !== (entry.designer || '')) changes.push('Designer: ' + draft.designer.trim());
    if (Number(draft.priceAud) !== (Number(entry.priceAud) || 0)) changes.push('Mid Cost USD: $' + (Number(draft.priceAud) || 0));
    if (Number(draft.uncPriceAud) !== (Number(entry.uncPriceAud) || 0)) changes.push('UNC/Proof Cost USD: $' + (Number(draft.uncPriceAud) || 0));
    if (draft.howToSpot.trim() !== (entry.howToSpot || '')) changes.push('Guide: ' + draft.howToSpot.trim());

    const nextAiNotes = aiNotesManuallyEdited ? draft.aiNotes.trim() : (changes.length ? changes.join('; ') : (entry.aiNotes || ''));
    return {
      ...entry,
      label: draft.label.trim() || entry.label,
      shortLabel: draft.label.trim() || entry.shortLabel,
      system: draft.system,
      denomination: draft.denomination.trim() || entry.denomination,
      year: draft.year.trim() || entry.year,
      mintmark: draft.mintmark.trim() || 'None',
      entryType: draft.entryType,
      mintage: draft.mintage.trim(),
      composition: draft.composition.trim(),
      designer: draft.designer.trim(),
      priceAud: Number(draft.priceAud) || 0,
      uncPriceAud: Number(draft.uncPriceAud) || 0,
      howToSpot: draft.howToSpot.trim(),
      aiNotes: nextAiNotes,
      originalCatalogInfo: origInfoText,
      updatedAt: new Date().toISOString()
    };
  };

  return el('div', { className: 'space-y-3 pb-8' }, Array.of(
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2.5' }, Array.of(
      el('div', { className: 'flex items-center justify-between' }, Array.of(
        el('h2', { className: 'font-extrabold text-sm text-slate-900', text: '✏️ Edit AU List Entry' }),
        el('button', {
          className: 'px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold active:bg-blue-100',
          text: '✨ AI Specs',
          onclick: async () => {
            try {
              const currentDraftEntry = buildUpdatedEntry();
              if (db.auChecklist) await db.auChecklist.put(currentDraftEntry);
              showToast('Fetching specs using AI & AI Notes...', 10000);
              const specs = await aiFetchNeededCoinSpecs(currentDraftEntry);
              const cleanComp = String(specs.composition || currentDraftEntry.composition || '').replace(/\s*\(<\$50\s*Face\)/ig, '').trim();
              if (db.auChecklist) {
                await db.auChecklist.put({
                  ...currentDraftEntry,
                  mintage: specs.mintage || currentDraftEntry.mintage,
                  composition: cleanComp,
                  designer: specs.designer || currentDraftEntry.designer,
                  priceAud: Number(specs.midGradeAud) || currentDraftEntry.priceAud,
                  uncPriceAud: Number(specs.uncGradeAud) || currentDraftEntry.uncPriceAud,
                  howToSpot: specs.howToSpot || currentDraftEntry.howToSpot,
                  updatedAt: new Date().toISOString()
                });
              }
              showToast('Specs & pricing updated!');
              renderApp();
            } catch (err) { showToast(err.message || 'Could not fetch specs.'); }
          }
        })
      )),
      el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Title' }), mkInput('label'))),
      el('div', { className: 'grid grid-cols-2 gap-2' }, Array.of(
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'System' }), sysSelect)),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Type' }), typeSelect))
      )),
      el('div', { className: 'grid grid-cols-3 gap-2' }, Array.of(
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Year' }), mkInput('year'))),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Denom' }), mkInput('denomination'))),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Mintmark' }), mkInput('mintmark')))
      )),
      el('div', { className: 'grid grid-cols-2 gap-2' }, Array.of(
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Mintage' }), mkInput('mintage'))),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Composition' }), mkInput('composition')))
      )),
      el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Designer(s)' }), mkInput('designer'))),
      el('div', { className: 'grid grid-cols-2 gap-2' }, Array.of(
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Mid-Grade Cost (USD)' }), mkInput('priceAud', 'number'))),
        el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'UNC/Proof Cost (USD)' }), mkInput('uncPriceAud', 'number')))
      )),
      el('label', { className: 'block' }, Array.of(el('span', { className: 'text-[11px] font-semibold text-slate-500 block mb-1', text: 'Identification & Error Guide' }), guideArea))
    )),
    el('div', { className: 'bg-white rounded-2xl border border-amber-200 p-3.5 shadow-xs space-y-2' }, Array.of(
      el('div', { className: 'flex items-center justify-between' }, Array.of(
        el('span', { className: 'text-xs font-bold text-amber-900', text: '🔒 Hidden AI Notes (Direct Info for ✨ AI Specs)' }),
        el('span', { className: 'text-[10px] font-semibold text-amber-700', text: 'AI Read-Only' })
      )),
      aiNotesArea
    )),
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2' }, Array.of(
      el('div', { className: 'flex items-center justify-between' }, Array.of(
        el('span', { className: 'text-xs font-bold text-slate-700', text: '🤖 Original Information' }),
        el('span', { className: 'text-[10px] font-semibold text-slate-400', text: 'Read-Only' })
      )),
      origArea
    )),
    el('div', { className: 'grid grid-cols-2 gap-2.5' }, Array.of(
      el('button', { className: 'py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold', text: 'Cancel', onclick: popView }),
      el('button', {
        className: 'py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-xs active:opacity-90',
        text: '💾 Save Entry',
        onclick: async () => {
          if (db.auChecklist) await db.auChecklist.put(buildUpdatedEntry());
          showToast('Saved AU List entry');
          popView();
        }
      })
    ))
  ));
}


async function renderAuStockView(key) {
  const allCatalog = await getLiveAuChecklist();
  const entry = allCatalog.find((e) => e.key === key);
  const activeItems = (await db.items.toArray()).filter((i) => !i.isSold && !i.isUnprocessed);
  const ownedByKey = matchActiveOwnedForChecklist(activeItems, allCatalog);
  const stock = ownedByKey[key] || [];
  const totalVal = stock.reduce((acc, i) => acc + (Number(i.valueAud) || 0), 0);
  const rawTitle = entry ? entry.label : key;
  const titleEl = el('h2', { className: 'font-bold text-sm text-slate-900 truncate cursor-pointer select-text', text: rawTitle + ' • My Stock' });
  attachTitleTapAndSearch(titleEl, /^australian?\b/i.test(rawTitle) ? rawTitle : 'Australian ' + rawTitle);

  return el('div', { className: 'space-y-3 pb-4' }, [
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2.5' }, [
      titleEl,
      el('div', { className: 'grid grid-cols-2 gap-2' }, [
        el('div', { className: 'bg-amber-50/70 border border-amber-200/80 rounded-xl px-3 py-2 text-xs font-bold text-amber-900', text: 'Owned: ' + stock.length + ' Coin(s)' }),
        el('div', { className: 'bg-blue-50/70 border border-blue-200/80 rounded-xl px-3 py-2 text-xs font-bold text-blue-900', text: 'Total Value: ' + formatMoney(totalVal) })
      ]),
      el('div', { className: 'flex items-center justify-between pt-0.5' }, [
        el('button', { className: 'px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800', text: APP_STATE.colShowPhotos ? '☰ Compact' : '🖼️ Photos', onclick: () => { APP_STATE.colShowPhotos = !APP_STATE.colShowPhotos; renderApp(); } }),
        el('button', { className: 'text-xs font-semibold text-blue-600', text: 'View Reference Specs ›', onclick: () => pushView({ screen: 'auNeeded', key }) })
      ])
    ]),
    el('div', { className: 'space-y-2' }, stock.map((item) => buildCollectionItemRowNode(item, APP_STATE.colShowPhotos)))
  ]);
}

function parseBanknoteFaceAud(item) {
  if (Number(item.faceValueAud) > 0) return Number(item.faceValueAud);
  const c = String(item.country || '').toLowerCase();
  if (c === 'australia' || c === 'australian') {
    const m = String(item.denomination || item.title || '').match(/\$(1|2|5|10|20|50|100)\b/);
    if (m) return Number(m.at(1));
  }
  return 0;
}

async function renderStatsView() {
  await syncCachedFxAndSpotGlobals();
  const all = (await db.items.toArray()).filter((i) => !i.isUnprocessed && !i.isSold);
  const isNotes = APP_STATE.statsMode === 'banknotes';
  let items = all.filter((i) => (isNotes ? i.category === 'banknote' : i.category !== 'banknote'));

  let totalGoldOz = 0;
  let totalSilverOz = 0;
  let liveBullionTotalUsd = 0;
  for (const it of all) {
    if (it.category === 'banknote') continue;
    const oz = Number(it.fineWeightOz) || 0;
    const m = String(it.metal || '').toLowerCase();
    if (oz > 0 && (m.includes('gold') || m.includes('ducat') || m.includes('sovereign'))) totalGoldOz += oz;
    else if (oz > 0 && m.includes('silver')) totalSilverOz += oz;
    liveBullionTotalUsd += computeItemBullionUsd(it).bullionUsd;
  }
  const bullionUpdatedAt = await getSetting('bullionUpdatedAt', '');
  const sf = APP_STATE.statsFilters;
  if (sf.countries.includes('Australia')) {
    items = items.filter((i) => String(i.country || '').toLowerCase() === 'australia');
  } else if (sf.countries.includes('International')) {
    items = items.filter((i) => String(i.country || '').toLowerCase() !== 'australia');
  }
  if (!isNotes && sf.metals.length) {
    items = items.filter((i) => sf.metals.some((m) => String(i.metal || '').toLowerCase().includes(m.toLowerCase())));
  }
  if (isNotes && sf.faceValueOnly) {
    items = items.filter((i) => parseBanknoteFaceAud(i) > 0);
  }

  let totalVal = 0;
  let goldMelt = 0;
  let silverMelt = 0;
  let faceTotal = 0;
  for (const it of items) {
    const v = Number(it.valueAud) || 0;
    totalVal += v;
    if (isNotes) {
      faceTotal += Math.min(v, parseBanknoteFaceAud(it));
    } else {
      const m = String(it.metal || '').toLowerCase();
      const b = Number(it.bullionAud) || 0;
      goldMelt += Number(it.goldBullionAud) || (m.includes('gold') ? b : 0);
      silverMelt += Number(it.silverBullionAud) || (m.includes('silver') ? b : 0);
    }
  }
  const numisVal = Math.max(0, totalVal - (isNotes ? faceTotal : goldMelt + silverMelt));
  const denom = totalVal > 0 ? totalVal : 1;
  const r = 46;
  const circ = 2 * Math.PI * r;

  const segs = isNotes
    ? Array.of(
        { label: 'Face Value', val: faceTotal, color: '#10b981' },
        { label: 'Numismatic', val: numisVal, color: '#1e3a8a' }
      )
    : Array.of(
        { label: 'Gold Melt', val: goldMelt, color: '#f59e0b' },
        { label: 'Silver Melt', val: silverMelt, color: '#94a3b8' },
        { label: 'Numismatic', val: numisVal, color: '#1e3a8a' }
      );

  let offset = 0;
  const circles = segs.map((s) => {
    const len = (s.val / denom) * circ;
    const dash = len.toFixed(1) + ' ' + circ.toFixed(1);
    const rot = (offset / circ) * 360 - 90;
    offset += len;
    return '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="' + s.color + '" stroke-width="14" stroke-dasharray="' + dash + '" transform="rotate(' + rot.toFixed(1) + ' 60 60)"/>';
  }).join('');

  const donutSvg = '<svg viewBox="0 0 120 120" class="w-28 h-28 shrink-0">' +
    '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="#e2e8f0" stroke-width="14"/>' +
    (totalVal > 0 ? circles : '') +
    '<text x="60" y="57" text-anchor="middle" font-size="8" fill="#64748b" font-weight="600">TOTAL (AUD)</text>' +
    '<text x="60" y="69" text-anchor="middle" font-size="11" fill="#0f172a" font-weight="800">' + formatMoney(totalVal) + '</text></svg>';
  const metricFn = (it) => {
    const v = Number(it.valueAud) || 0;
    if (isNotes) {
      const f = parseBanknoteFaceAud(it);
      if (APP_STATE.topTabMetric === 'face') return f;
      if (APP_STATE.topTabMetric === 'collection') return Math.max(0, v - f);
      return v;
    }
    const b = Number(it.bullionAud) || 0;
    if (APP_STATE.topTabMetric === 'bullion') return b;
    if (APP_STATE.topTabMetric === 'collection') return Math.max(0, v - b);
    return v;
  };

  let ranked = items.slice();
  if (isNotes && APP_STATE.topTabMetric === 'face') ranked = ranked.filter((i) => parseBanknoteFaceAud(i) > 0);
  if (!isNotes && APP_STATE.topTabMetric === 'bullion') ranked = ranked.filter((i) => (Number(i.bullionAud) || 0) > 0);
  ranked.sort((a, b) => metricFn(b) - metricFn(a));
  const topList = ranked.slice(0, APP_STATE.topLimit);

  const toggleCountry = (c) => {
    sf.countries = sf.countries.includes(c) ? new Array() : Array.of(c);
    renderApp();
  };
  const toggleMetal = (m) => {
    const idx = sf.metals.indexOf(m);
    if (idx >= 0) sf.metals.splice(idx, 1); else sf.metals.push(m);
    renderApp();
  };
  const clearStatsFilters = () => {
    APP_STATE.statsFilters = { status: 'unsold', countries: new Array(), metals: new Array(), categories: new Array(), faceValueOnly: false };
    renderApp();
  };

  const pillCls = (on) => 'px-2.5 py-1 rounded-full text-xs font-semibold border shrink-0 transition ' + (on ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200');
  const filterRow = isNotes
    ? Array.of(
        el('button', { className: 'px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-600 text-white shadow-2xs shrink-0', text: 'Coins', onclick: () => { APP_STATE.statsMode = 'coins'; APP_STATE.topTabMetric = 'total'; clearStatsFilters(); } }),
        el('button', { className: pillCls(sf.countries.includes('Australia')), text: 'Australian', onclick: () => toggleCountry('Australia') }),
        el('button', { className: pillCls(sf.countries.includes('International')), text: 'International', onclick: () => toggleCountry('International') }),
        el('button', { className: pillCls(sf.faceValueOnly), text: 'Face Value', onclick: () => { sf.faceValueOnly = !sf.faceValueOnly; renderApp(); } }),
        el('button', { className: 'ml-auto shrink-0 text-xs font-semibold text-blue-600 px-1', text: 'Clear', onclick: clearStatsFilters })
      )
    : Array.of(
        el('button', { className: 'px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-600 text-white shadow-2xs shrink-0', text: 'Banknotes', onclick: () => { APP_STATE.statsMode = 'banknotes'; APP_STATE.topTabMetric = 'total'; clearStatsFilters(); } }),
        el('button', { className: pillCls(sf.countries.includes('Australia')), text: 'Australia', onclick: () => toggleCountry('Australia') }),
        el('button', { className: pillCls(sf.metals.includes('Gold')), text: 'Gold', onclick: () => toggleMetal('Gold') }),
        el('button', { className: pillCls(sf.metals.includes('Silver')), text: 'Silver', onclick: () => toggleMetal('Silver') }),
        el('button', { className: 'ml-auto shrink-0 text-xs font-semibold text-blue-600 px-1', text: 'Clear', onclick: clearStatsFilters })
      );

  const metricTabs = isNotes
    ? Array.of({ id: 'total', label: 'All' }, { id: 'face', label: 'Face Value' }, { id: 'numismatic', label: 'Numismatic' }, { id: 'collection', label: 'Collection' })
    : Array.of({ id: 'total', label: 'All' }, { id: 'bullion', label: 'Bullion' }, { id: 'numismatic', label: 'Numismatic' }, { id: 'collection', label: 'Collection' });
  const liveBullionCard = !isNotes
    ? el('div', { className: 'bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 shadow-xs space-y-1' }, Array.of(
        el('div', { className: 'flex items-center justify-between gap-2' }, Array.of(
          el('span', { className: 'text-xs font-extrabold text-slate-900', text: '🪙 Live Bullion: ' + formatMoney(liveBullionTotalUsd) + ' AUD' }),
          el('button', {
            className: 'px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold flex items-center gap-1 active:scale-95 transition shrink-0',
            text: '🔄 Live Price',
            onclick: async () => {
              try {
                showToast('Fetching live Gold, Silver & USD/AUD rates...', 6000);
                await refreshLiveBullionAndFx();
                showToast('Live bullion & FX updated!');
                renderApp();
              } catch (err) {
                showToast(err.message || 'Live price check failed.');
              }
            }
          })
        )),
        el('div', { className: 'flex items-center justify-between text-[11px] text-slate-500' }, Array.of(
          el('span', { text: 'Au ' + totalGoldOz.toFixed(4) + 'oz • Ag ' + totalSilverOz.toFixed(4) + 'oz' }),
          el('span', { className: 'font-mono text-[10px] text-slate-500 text-right', text: formatDateTime24(bullionUpdatedAt) })
        ))
      ))
    : null;

  return el('div', { className: 'space-y-3 pb-4' }, Array.of(
    liveBullionCard,
    el('div', { className: 'flex items-center gap-1.5 overflow-x-auto no-scrollbar' }, filterRow),
  el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2.5' }, Array.of(
      el('div', { className: 'flex items-center justify-between' }, Array.of(
        el('span', { className: 'text-xs font-bold text-slate-900', text: isNotes ? 'Banknote Valuation (AUD)' : 'Portfolio Valuation (AUD)' }),
        el('span', { className: 'text-xs font-semibold text-slate-500', text: items.length + (isNotes ? ' Note(s)' : ' Coin(s)') })
      )),
      el('div', { className: 'flex items-center gap-3.5' }, Array.of(
        el('div', { svgMarkup: donutSvg }),
        el('div', { className: 'flex-1 space-y-1.5 text-xs' }, segs.map((s) =>
          el('div', { className: 'flex items-center justify-between gap-2' }, Array.of(
            el('div', { className: 'flex items-center gap-1.5' }, Array.of(el('span', { className: 'w-2.5 h-2.5 rounded-full shrink-0', style: 'background:' + s.color }), el('span', { className: 'text-slate-600 font-medium', text: s.label }))),
            el('span', { className: 'font-bold text-slate-900', text: formatMoney(s.val) + ' (' + (totalVal > 0 ? Math.round((s.val / totalVal) * 100) : 0) + '%)' })
          ))
        ))
      ))
    )),
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2.5' }, Array.of(
      el('div', { className: 'flex items-center justify-between' }, Array.of(
        el('span', { className: 'text-xs font-bold text-slate-900', text: 'Top Items' }),
        el('div', { className: 'flex gap-1' }, Array.of(20, 50, 100).map((lim) => el('button', { className: 'px-2 py-0.5 rounded-lg text-xs font-bold ' + (APP_STATE.topLimit === lim ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'), text: 'Top ' + lim, onclick: () => { APP_STATE.topLimit = lim; renderApp(); } })))
      )),
      el('div', { className: 'grid grid-cols-4 bg-slate-100 p-0.5 rounded-xl text-xs font-semibold' }, metricTabs.map((mt) => el('button', { className: 'py-1 rounded-lg transition ' + (APP_STATE.topTabMetric === mt.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'), text: mt.label, onclick: () => { APP_STATE.topTabMetric = mt.id; renderApp(); } }))),
      topList.length
        ? el('div', { className: 'divide-y divide-slate-100' }, topList.map((it, idx) =>
            el('div', { className: 'py-2 flex items-center gap-2.5 cursor-pointer active:bg-slate-50', onclick: () => pushView({ screen: 'itemDetail', uuid: it.uuid }) }, Array.of(
              el('span', { className: 'w-5 text-xs font-bold text-slate-400 text-center shrink-0', text: String(idx + 1) }),
              el('div', { className: 'w-9 h-9 shrink-0 coin-well rounded-full overflow-hidden border border-slate-600' }, Array.of(imgEl(resolveListThumbnail(it), 'w-full h-full coin-circle'))),
              el('div', { className: 'min-w-0 flex-1' }, Array.of(el('div', { className: 'font-bold text-xs text-slate-900 truncate', text: it.title }), el('div', { className: 'text-xs text-slate-400 truncate', text: it.country + ' • ' + it.year }))),
              el('span', { className: 'font-extrabold text-xs text-slate-900 shrink-0', text: formatMoney(metricFn(it)) })
            ))
          ))
        : el('div', { className: 'py-4 text-center text-xs text-slate-400', text: 'No matching items.' })
    ))
  ));
}

const SYNC_TIERS = ['off', 'minimal', 'partial', 'full'];
const SYNC_DESCRIPTIONS = {
  off: 'Off: Disables iCloud sync.',
  minimal: 'Minimal: Syncs versioned database with zero images.',
  partial: 'Partial: Syncs database + default list thumbnail per coin.',
  full: 'Full: Syncs complete database & all collection photos.'
};

async function runLoadNewAuListInSettings(customSinceIso = '') {
  beginApiCall();
  try {
    await withScreenWakeLock(async () => {
      const allCatalog = await getLiveAuChecklist();
      const ownedByKey = matchActiveOwnedForChecklist(await db.items.toArray(), allCatalog);
      const needed = allCatalog.filter((e) => !(ownedByKey.get ? ownedByKey.get(e.key) : (ownedByKey[e.key] || new Array())).length);
      const savedLastChecked = await getSetting('auNewListLastCheckedAt', '');
      const effectiveSince = customSinceIso || savedLastChecked || '2026-12-01';
      const { priceUpdates, newEntries } = await aiLoadNewAuListFromRam(needed, allCatalog.map((c) => c.key), effectiveSince, (msg) => showToast(msg, 10000));
      const now = new Date().toISOString();
      for (const u of priceUpdates) {
        const existing = allCatalog.find((c) => c.key === u.key);
        if (existing) await db.auChecklist.put({ ...existing, priceAud: Number(u.priceAud) || existing.priceAud, uncPriceAud: Number(u.uncPriceAud) || existing.uncPriceAud, updatedAt: now });
      }
      for (const ne of newEntries) {
        const img = buildCoinSvg({ denom: ne.denomination || '$2', label: ne.year, sub: ne.shortLabel || ne.label, badge: 'NEW' });
        await db.auChecklist.put({ ...ne, priceAud: Number(ne.defaultPriceAud) || 15, uncPriceAud: Math.round((Number(ne.defaultPriceAud) || 15) * 2), detailPhotos: new Array(), image: img, fallbackImage: img, isCustomScanned: true, updatedAt: now });
      }
      await setSetting('auNewListLastCheckedAt', now);
      showToast('Updated ' + priceUpdates.length + ' Needed prices' + (newEntries.length ? ' & added ' + newEntries.length + ' RAM release(s)!' : '!'));
      openSettingsModal();
      renderApp();
    });
  } catch (err) {
    showToast(err.message || 'Load New AU List failed.');
  } finally {
    endApiCall();
  }
}

async function runBulkRepriceItems(targetItems) {
  if (!targetItems.length) return showToast('No items to re-price.');
  beginApiCall();
  try {
    await withScreenWakeLock(async () => {
      await refreshLiveBullionAndFx();
      const updates = await aiBulkRevalueCollection(targetItems, (msg) => showToast(msg, 12000));
      for (const u of updates) {
        const existing = targetItems.find((i) => i.uuid === u.uuid);
        if (!existing) continue;
        const priced = computeRepricedUsdValues(existing, u);
        await saveCollectionItem({
          ...existing,
          goldBullionAud: priced.goldBullionUsd,
          silverBullionAud: priced.silverBullionUsd,
          bullionAud: priced.bullionUsd,
          faceValueAud: Number(u.faceValueAud) || Number(existing.faceValueAud) || 0,
          valueAud: priced.valueUsd
        });
      }
      showToast('Re-priced ' + updates.length + ' item(s) with live AUD rates!');
      renderApp();
    });
  } finally {
    endApiCall();
  }
}

async function openSettingsModal() {
  const modal = document.getElementById('settings-modal');
  modal.classList.remove('hidden');
  modal.innerHTML = '';

  const state = await getSetting('syncState', { mode: 'off', lastSyncAt: '' });
  const activeMode = SYNC_TIERS.includes(state.mode) ? state.mode : 'off';
  const activeIdx = Math.max(0, SYNC_TIERS.indexOf(activeMode));
  const routing = typeof getActiveApiRoutingState === 'function' ? await getActiveApiRoutingState() : { freeKey: await getSetting('geminiApiKey', ''), paidKey: '', stickyPaidActive: false, isPaidDefault: false };
  const hasAnyKey = Boolean(routing.freeKey || routing.paidKey);
  const newListCheckedAt = await getSetting('auNewListLastCheckedAt', '');
  const storage = await getStorageEstimate();
  const cycle = typeof getPacificCycleInfo === 'function' ? getPacificCycleInfo() : { cycleKey: '', calMonthKey: '' };
  const rawTok = await getSetting('tokenTelemetry', { dayKey: '', monthKey: '', freeDay: 0, freeMonth: 0, freeAll: 0, paidDay: 0, paidMonth: 0, paidAll: 0, paidCostAud: 0 });
  const tok = {
    freeDay: rawTok.dayKey === cycle.cycleKey ? (rawTok.freeDay || 0) : 0,
    freeMonth: rawTok.monthKey === cycle.calMonthKey ? (rawTok.freeMonth || 0) : 0,
    freeAll: rawTok.freeAll || 0,
    paidDay: rawTok.dayKey === cycle.cycleKey ? (rawTok.paidDay || 0) : 0,
    paidMonth: rawTok.monthKey === cycle.calMonthKey ? (rawTok.paidMonth || 0) : 0,
    paidAll: rawTok.paidAll || 0,
    paidCostAud: Number(rawTok.paidCostAud) || 0
  };
  const fmtTok = (n) => (n >= 1000000 ? (n / 1000000).toFixed(2) + 'M' : n >= 1000 ? (n / 1000).toFixed(1) + 'K' : String(n));

  const tierDescriptions = {
    off: 'Off: Disables iCloud sync. Collection remains safely stored locally in IndexedDB.',
    minimal: 'Minimal: Syncs collection.csv, au_checklist.json & collection_stats.json only (no images).',
    partial: 'Partial: Syncs CSV + AU checklist + 200x200px cropped thumbnails.',
    full: 'Full: Complete sync of CSV, AU checklist, thumbnails, and full-res images.'
  };

  let selectedSinceDate = newListCheckedAt ? newListCheckedAt.slice(0, 10) : '2026-12-01';
  const sinceDateInput = el('input', {
    type: 'date',
    value: selectedSinceDate,
    className: 'bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-500',
    onchange: async (e) => {
      selectedSinceDate = e.target.value || '2026-12-01';
      await setSetting('auNewListLastCheckedAt', selectedSinceDate);
    }
  });

  const loadNewAuBtn = el('div', { className: 'space-y-1.5' }, Array.of(
    el('div', { className: 'flex items-center gap-1.5' }, Array.of(
      el('button', {
        disabled: !hasAnyKey,
        className: 'flex-1 py-2.5 px-2.5 rounded-xl text-xs font-bold border transition ' + (hasAnyKey ? 'bg-white border-blue-200 text-blue-600 shadow-2xs active:bg-blue-50' : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'),
        text: '🆕 Load New AU List',
        onclick: () => runLoadNewAuListInSettings(selectedSinceDate)
      }),
      el('div', { className: 'flex items-center gap-1 shrink-0' }, Array.of(
        el('span', { className: 'text-[10px] font-semibold text-slate-400', text: 'Since:' }),
        sinceDateInput
      ))
    ))
  ));

  const zipInput = el('input', { type: 'file', accept: '.zip', className: 'hidden', onchange: async (e) => { const f = e.target.files && e.target.files.at(0); if (!f) return; try { await importCollectionZip(f, (msg) => showToast(msg, 8000)); showToast('Backup restored!'); openSettingsModal(); renderApp(); } catch (err) { showToast(err.message || 'ZIP restore failed.'); } e.target.value = ''; } });

  const isOnline = navigator.onLine;
  const syncThemeMap = {
    minimal: { pill: 'bg-orange-50 text-orange-700 border-orange-200', dot: 'bg-orange-500' },
    partial: { pill: 'bg-amber-50 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
    full: { pill: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' }
  };
  const syncTheme = syncThemeMap[activeMode] || { pill: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' };
  const isBusy = (Number(window._activeApiCalls) || 0) > 0;

  const settingsHeader = el('header', {
    className: 'sticky top-0 z-30 bg-[#F8FAFC]/95 backdrop-blur border-b border-slate-200/80 px-4 py-2.5',
    style: 'padding-top: calc(env(safe-area-inset-top) + 10px);'
  }, Array.of(
    el('div', { className: 'max-w-[390px] mx-auto flex items-center justify-between' }, Array.of(
      el('div', { className: 'flex items-center gap-2' }, Array.of(
        el('span', { className: 'w-5 h-5 rounded-full bg-amber-400 border border-amber-500 inline-block shadow-inner' }),
        el('span', { className: 'font-bold text-lg tracking-tight text-slate-900', text: 'CoinList' })
      )),
      el('div', { className: 'flex items-center gap-1.5' }, Array.of(
        el('span', { className: (isBusy ? '' : 'hidden ') + 'processing-pill-clone text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1' }, Array.of(
          el('span', { className: 'w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse' }),
          ' Processing'
        )),
        el('span', { className: isOnline ? 'text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1' : 'text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1' }, Array.of(
          el('span', { className: 'w-1.5 h-1.5 rounded-full ' + (isOnline ? 'bg-emerald-500' : 'bg-amber-500') }),
          isOnline ? ' Online' : ' Offline'
        )),
        el('span', { className: 'text-[11px] font-medium px-2 py-0.5 rounded-full border flex items-center gap-1 ' + syncTheme.pill }, Array.of(
          el('span', { className: 'w-1.5 h-1.5 rounded-full ' + syncTheme.dot }),
          ' iCloud'
        ))
      ))
    ))
  ));

  modal.appendChild(settingsHeader);
  modal.appendChild(
    el('div', { className: 'max-w-[390px] mx-auto px-3.5 pt-3 space-y-3.5 pb-16' }, Array.of(
      el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3' }, Array.of(
        el('div', { className: 'flex items-center justify-between' }, Array.of(el('span', { className: 'font-bold text-sm text-slate-900', text: '☁️ iCloud Sync' }), el('span', { className: 'text-xs font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700', text: 'Active: ' + activeMode.toUpperCase() }))),
        el('input', { type: 'range', min: 0, max: 3, step: 1, value: activeIdx, className: 'w-full accent-slate-900', oninput: async (e) => { await setSetting('syncState', { ...state, mode: SYNC_TIERS.at(Number(e.target.value)) }); await updateHeaderStatus(); openSettingsModal(); } }),
        el('div', { className: 'grid grid-cols-4 text-xs font-semibold text-slate-500' }, Array.of('Off', 'Minimal', 'Partial', 'Full').map((lbl, i) => el('span', { className: (i === 0 ? 'text-left' : i === 3 ? 'text-right' : 'text-center') + (i === activeIdx ? ' text-slate-900 font-bold' : ''), text: lbl }))),
        el('div', { className: 'bg-slate-50 rounded-xl p-2.5 text-xs text-slate-600 border border-slate-100', text: tierDescriptions[activeMode] }),
        el('div', { className: 'grid grid-cols-2 gap-2' }, Array.of(
          el('button', { className: 'py-2 rounded-xl bg-slate-900 text-white text-xs font-bold', text: '↻ Sync Now', onclick: async () => { try { showToast('Syncing with iCloud...', 6000); const res = await performVersionedICloudSync(activeMode, (msg) => showToast(msg, 6000)); if (res && res.reason === 'picker_cancelled') return; showToast('iCloud Sync complete!'); openSettingsModal(); renderApp(); } catch (err) { showToast(err.message || 'iCloud Sync failed.'); } } }),
          el('button', { className: 'py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold', text: '📁 Share to iCloud', onclick: async () => { try { await exportCollectionZip((msg) => showToast(msg, 6000)); showToast('Save ZIP to iCloud Drive in Share Sheet'); } catch (err) { showToast(err.message || 'Export failed.'); } } })
        ))
      )),
      el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3' }, Array.of(
        el('div', { className: 'flex items-center justify-between' }, Array.of(
          el('span', { className: 'font-bold text-sm text-slate-900', text: '✨ Google AI & Dual-Key Routing' }),
          el('span', { className: 'text-xs font-bold px-2 py-0.5 rounded-full ' + (routing.isPaidDefault ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-blue-50 text-blue-700 border border-blue-200'), text: routing.isPaidDefault ? 'Paid Default' : 'Free Default' })
        )),
        el('div', {}, Array.of(
          el('label', { className: 'text-xs font-semibold text-slate-500 block mb-1', text: 'Free Tier API Key (Default for Everyday Scans)' }),
          el('input', { type: 'password', value: routing.freeKey, placeholder: 'Paste Free AIza... key here', className: 'w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900', onchange: async (e) => { await setSetting('geminiFreeApiKey', e.target.value.trim()); await setSetting('geminiApiKey', e.target.value.trim()); showToast('Free API key saved'); await updateHeaderStatus(); openSettingsModal(); } })
        )),
        el('div', {}, Array.of(
          el('label', { className: 'text-xs font-semibold text-slate-500 block mb-1', text: 'Paid Tier 1 API Key (Bulk >20 & Daily Overflow)' }),
          el('input', { type: 'password', value: routing.paidKey, placeholder: 'Paste Paid AIza... key here (Optional)', className: 'w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900', onchange: async (e) => { await setSetting('geminiPaidApiKey', e.target.value.trim()); showToast('Paid API key saved'); await updateHeaderStatus(); openSettingsModal(); } })
        )),
        routing.stickyPaidActive ? el('div', { className: 'flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs text-emerald-800' }, Array.of(el('span', { text: 'Free quota tripped — Paid active until 7:01pm PT' }), el('button', { className: 'font-bold underline ml-2 shrink-0', text: 'Reset', onclick: async () => { await setSetting('paidFallbackActiveUntil', ''); await updateHeaderStatus(); openSettingsModal(); } }))) : null,
        el('div', { className: 'bg-slate-50 rounded-xl border border-slate-200/80 p-2.5 space-y-1.5 text-xs' }, Array.of(
          el('div', { className: 'grid grid-cols-4 font-semibold text-slate-400 border-b border-slate-200/70 pb-1' }, Array.of(el('span', { text: 'Tokens' }), el('span', { className: 'text-right', text: 'Today' }), el('span', { className: 'text-right', text: 'Month' }), el('span', { className: 'text-right', text: 'Total' }))),
          el('div', { className: 'grid grid-cols-4 text-slate-700' }, Array.of(el('span', { className: 'font-medium', text: 'Free' }), el('span', { className: 'text-right font-semibold', text: fmtTok(tok.freeDay) }), el('span', { className: 'text-right font-semibold', text: fmtTok(tok.freeMonth) }), el('span', { className: 'text-right font-bold', text: fmtTok(tok.freeAll) }))),
          el('div', { className: 'grid grid-cols-4 text-emerald-700' }, Array.of(el('span', { className: 'font-medium', text: 'Paid' }), el('span', { className: 'text-right font-semibold', text: fmtTok(tok.paidDay) }), el('span', { className: 'text-right font-semibold', text: fmtTok(tok.paidMonth) }), el('span', { className: 'text-right font-bold', text: fmtTok(tok.paidAll) }))),
          el('div', { className: 'flex items-center justify-between pt-1 border-t border-slate-200/70' }, Array.of(
            el('span', { className: 'font-bold text-slate-800', text: 'Est. Paid Cost: $' + tok.paidCostAud.toFixed(2) + ' AUD' }),
            el('button', { className: 'text-rose-600 font-bold underline', text: 'Reset', onclick: async () => { if (!window.confirm('Reset Today, This Month, All-Time token counts and Estimated Paid Cost to zero?')) return; await setSetting('tokenTelemetry', { dayKey: cycle.cycleKey, monthKey: cycle.calMonthKey, freeDay: 0, freeMonth: 0, freeAll: 0, paidDay: 0, paidMonth: 0, paidAll: 0, paidCostAud: 0 }); showToast('Token counters reset'); openSettingsModal(); } })
          ))
        )),
        loadNewAuBtn,
        el('button', { disabled: !hasAnyKey, className: 'w-full py-2.5 rounded-xl text-xs font-bold shadow-xs transition ' + (hasAnyKey ? 'bg-amber-400 text-slate-950 active:opacity-90' : 'bg-slate-200 text-slate-400 cursor-not-allowed'), text: 'Re-Price All Collection Items in AUD', onclick: async () => { try { const items = await db.items.toArray(); await runBulkRepriceItems(items); } catch (err) { showToast(err.message || 'Bulk re-price failed.'); } } })
      )),
      el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3' }, Array.of(
        el('div', { className: 'flex items-center justify-between' }, Array.of(el('span', { className: 'font-bold text-sm text-slate-900', text: '💾 Local Backup & Storage' }), el('span', { className: 'text-xs font-semibold text-emerald-700', text: 'Persistent Locked' }))),
        el('div', { className: 'flex items-center justify-between text-xs text-slate-600' }, Array.of(el('span', { text: 'Used: ' + storage.usedMB + ' MB' }), el('span', { text: 'Last Backup: ' + (state.lastBackupAt ? state.lastBackupAt.slice(0, 10) : 'Never') }))),
        el('div', { className: 'grid grid-cols-2 gap-2' }, Array.of(
          el('button', { className: 'py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800', text: '↑ Export Backup (.ZIP)', onclick: async () => { try { await exportCollectionZip((msg) => showToast(msg, 8000)); showToast('Backup exported!'); openSettingsModal(); } catch (err) { showToast(err.message || 'Export failed.'); } } }),
          el('label', { className: 'py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 text-center cursor-pointer' }, Array.of('↓ Import Backup (.ZIP)', zipInput))
        ))
      )),
      el('button', {
        className: 'w-full py-3 rounded-2xl bg-slate-900 text-white text-xs font-bold shadow-xs flex items-center justify-center gap-2 active:scale-[0.99] transition',
        text: '🛠️ Initialise & Debug Tools ›',
        onclick: () => { closeSettingsModal(); pushView({ screen: 'initDebug' }); }
      })
    ))
  );
}



function closeSettingsModal() {
  const modal = document.getElementById('settings-modal');
  modal.classList.add('hidden');
  modal.replaceChildren();
  updateHeaderStatus();
}

async function persistPreloadChunkRows(rows, allCatalog, markFullDone, nowIso) {
  for (const row of rows) {
    const existing = allCatalog.find((c) => c.key === row.key);
    const cleanComp = String(row.composition || (existing && existing.composition) || '').replace(/\s*\(<\$50\s*Face\)/ig, '').trim();
    if (existing) {
      await db.auChecklist.put({
        ...existing,
        mintage: row.mintage || existing.mintage,
        composition: cleanComp,
        designer: row.designer || existing.designer,
        priceAud: Number(row.priceAud) || existing.priceAud,
        uncPriceAud: Number(row.uncPriceAud) || existing.uncPriceAud,
        howToSpot: row.howToSpot || existing.howToSpot,
        updatedAt: nowIso
      });
    } else if (markFullDone && row.isNewDiscovered && row.key && row.label) {
      const sys = row.system === 'Proof' ? 'Proof' : 'Uncirculated';
      const denom = row.denomination || 'Set';
      const svg = buildCoinSvg({ denom, label: row.year || '', sub: row.label, badge: sys === 'Proof' ? 'PROOF' : 'UNC' });
      await db.auChecklist.put({
        key: row.key, system: sys, denomination: denom, year: String(row.year || ''), mintmark: 'None',
        label: row.label, shortLabel: row.label, entryType: sys.toLowerCase(), isDistinctDesign: true,
        priceAud: Number(row.priceAud) || 25, uncPriceAud: Number(row.uncPriceAud) || 40,
        mintage: row.mintage || '', composition: cleanComp, designer: row.designer || '',
        howToSpot: row.howToSpot || '', detailPhotos: new Array(), image: svg,
        fallbackImage: svg, isCustomScanned: true, updatedAt: nowIso
      });
    }
  }
}

async function runAuPreloadEntries(targetEntries, markFullDone = false) {
  beginApiCall();
  try {
    await withScreenWakeLock(async () => {
      const allCatalog = await getLiveAuChecklist();
      const now = new Date().toISOString();
      let totalSaved = 0;
      const enriched = await aiPreloadFullAuList(
        targetEntries,
        (msg) => showToast(msg, 12000),
        markFullDone,
        async (chunkRows) => {
          await persistPreloadChunkRows(chunkRows, allCatalog, markFullDone, now);
          totalSaved += chunkRows.length;
        }
      );
      if (markFullDone) await setSetting('auListPreloadedAt', now);
      showToast('Pre-loaded ' + (totalSaved || enriched.length) + ' AU coin specs!');
      renderApp();
    });
  } finally {
    endApiCall();
  }
}
function isAuEntryAlreadyKnown(entry) {
  if (!entry) return false;
  return Boolean(
    String(entry.mintage || '').trim() ||
    String(entry.howToSpot || '').trim() ||
    String(entry.designer || '').trim()
  );
}

async function renderInitDebugView() {
  const routing = await getActiveApiRoutingState();
  const hasAnyKey = Boolean(routing.freeKey || routing.paidKey);
  const preloadedAt = await getSetting('auListPreloadedAt', '');
  const debugRamCheckedAt = await getSetting('debugRamLastCheckedAt', '');
  const debugRamReport = await getSetting('debugRamReportText', 'No RAM release check run yet.');
  const logLevel = typeof getDebugLogLevel === 'function' ? await getDebugLogLevel() : 'minimal';

  let sampleCount = 3;
  let recentCount = 4;
  let oldestCount = 4;

  const radioOpt = (val, label) => el('label', { className: 'flex items-center gap-1.5 text-xs font-semibold cursor-pointer ' + (routing.overrideMode === val ? 'text-slate-900' : 'text-slate-500') }, Array.of(
    el('input', {
      type: 'radio',
      name: 'api-override-radio',
      checked: routing.overrideMode === val,
      className: 'accent-slate-900 w-4 h-4',
      onchange: async () => {
        await setSetting('debugApiOverride', val);
        await updateHeaderStatus();
        renderApp();
      }
    }),
    el('span', { text: label })
  ));

  const logRadioOpt = (val, label) => el('label', { className: 'flex items-center gap-1.5 text-xs font-semibold cursor-pointer ' + (logLevel === val ? 'text-slate-900' : 'text-slate-500') }, Array.of(
    el('input', {
      type: 'radio',
      name: 'debug-log-level-radio',
      checked: logLevel === val,
      className: 'accent-slate-900 w-4 h-4',
      onchange: async () => {
        await setSetting('debugLogLevel', val);
        renderApp();
      }
    }),
    el('span', { text: label })
  ));

  const sampleInput = el('input', { type: 'number', min: '1', max: '25', value: '3', className: 'w-16 bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 text-xs font-bold text-center text-slate-900', oninput: (e) => { sampleCount = Math.max(1, Number(e.target.value) || 3); } });
  const recentInput = el('input', { type: 'number', min: '1', max: '50', value: '4', className: 'w-16 bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 text-xs font-bold text-center text-slate-900', oninput: (e) => { recentCount = Math.max(1, Number(e.target.value) || 4); } });
  const oldestInput = el('input', { type: 'number', min: '1', max: '50', value: '4', className: 'w-16 bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 text-xs font-bold text-center text-slate-900', oninput: (e) => { oldestCount = Math.max(1, Number(e.target.value) || 4); } });

  return el('div', { className: 'space-y-3.5 pb-8' }, Array.of(
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5' }, Array.of(
      el('div', { className: 'flex items-center justify-between' }, Array.of(
        el('span', { className: 'font-bold text-sm text-slate-900', text: '📚 AU List Full Initialisation' }),
        preloadedAt ? el('span', { className: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200', text: 'Loaded ' + preloadedAt.slice(0, 10) }) : null
      )),
      el('button', {
        disabled: !hasAnyKey,
        className: 'w-full py-2.5 rounded-xl text-xs font-bold shadow-xs transition ' + (hasAnyKey ? 'bg-blue-600 text-white active:opacity-90' : 'bg-slate-200 text-slate-400 cursor-not-allowed'),
        text: '📚 Pre-Load AU List (Full Catalog)',
        onclick: async () => {
          try {
            const allCatalog = await getLiveAuChecklist();
            const unpopulated = allCatalog.filter((e) => !isAuEntryAlreadyKnown(e));
            if (!unpopulated.length) return showToast('All AU List entries already have specs/descriptions!');
            await runAuPreloadEntries(unpopulated, true);
          } catch (err) { showToast(err.message || 'Full pre-load failed.'); }
        }
      }),
      el('div', { className: 'pt-2 border-t border-slate-100 space-y-1.5' }, Array.of(
        el('div', { className: 'text-xs font-bold text-slate-800', text: '🖼️ Bulk Import AU Image URLs (Save Locally)' }),
        el('textarea', {
          id: 'bulk-au-img-csv',
          rows: 2,
          placeholder: 'Optional CSV (key,reverseUrl,obverseUrl) — leave blank to import built-in verified Numista seed URLs...',
          className: 'w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-[11px] font-mono text-slate-900 focus:outline-none focus:border-blue-500'
        }),
        el('button', {
          className: 'w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-xs active:opacity-90',
          text: '📥 Download & Save AU List Images Locally',
          onclick: async () => {
            beginApiCall();
            try {
              await ensureMigrationsLoaded();
              const csvBox = document.getElementById('bulk-au-img-csv');
              const count = await importAuImagesFromCsvOrNumista(csvBox ? csvBox.value : '', (msg) => showToast(msg, 10000));
              showToast('Saved ' + count + ' AU List item photo set(s) locally!');
              renderApp();
            } catch (err) {
              showToast(err.message || 'Bulk image import failed.');
            } finally {
              endApiCall();
            }
          }
        })
      ))
    )),
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2' }, Array.of(
      el('div', { className: 'flex items-center justify-between' }, Array.of(
        el('span', { className: 'font-bold text-sm text-slate-900', text: '📋 Debug Logging Level' }),
        el('span', { className: 'text-[10px] font-semibold text-slate-400', text: logLevel === 'full' ? '2h retention' : '24h retention' })
      )),
      el('div', { className: 'grid grid-cols-2 gap-2 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2' }, Array.of(
        logRadioOpt('minimal', 'Minimal'),
        logRadioOpt('full', 'Full')
      ))
    )),
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3.5' }, Array.of(
      el('div', { className: 'space-y-2' }, Array.of(
        el('div', { className: 'font-bold text-sm text-slate-900', text: '🛠️ Debug Tools & API Key Override' }),
        el('div', { className: 'flex items-center justify-between bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2' }, Array.of(
          radioOpt('auto', 'Auto (Smart)'),
          radioOpt('free', 'Free Only'),
          radioOpt('paid', 'Paid Only')
        ))
      )),
      el('div', { className: 'pt-3 border-t border-slate-100 space-y-2' }, Array.of(
        el('div', { className: 'text-xs font-bold text-slate-800', text: 'Pre-Load AU List (Sample)' }),
        el('div', { className: 'flex items-center gap-2' }, Array.of(
          el('button', {
            disabled: !hasAnyKey,
            className: 'flex-1 py-2.5 rounded-xl text-xs font-bold transition ' + (hasAnyKey ? 'bg-slate-900 text-white active:opacity-90' : 'bg-slate-200 text-slate-400 cursor-not-allowed'),
            text: '🧪 Pre-Load AU List (Sample)',
            onclick: async () => {
              try {
                const allCatalog = await getLiveAuChecklist();
                const picked = new Array();
                for (const sys of Array.of('Decimal', 'PreDecimal', 'Uncirculated', 'Proof')) {
                  const sysEntries = allCatalog
                    .filter((e) => e.system === sys && !isAuEntryAlreadyKnown(e))
                    .sort((a, b) => (parseInt(a.year, 10) || 0) - (parseInt(b.year, 10) || 0));
                  const byDenom = new Map();
                  for (const e of sysEntries) {
                    const arr = byDenom.get(e.denomination) || new Array();
                    if (arr.length < sampleCount) { arr.push(e); byDenom.set(e.denomination, arr); }
                  }
                  for (const arr of byDenom.values()) picked.push(...arr);
                }
                if (!picked.length) return showToast('All sample AU List entries already have specs/descriptions!');
                await runAuPreloadEntries(picked, false);
              } catch (err) { showToast(err.message || 'Sample pre-load failed.'); }
            }
          }),
          el('span', { className: 'text-xs font-semibold text-slate-500', text: 'Count:' }),
          sampleInput
        ))
      )),
      el('div', { className: 'pt-3 border-t border-slate-100 space-y-2' }, Array.of(
        el('div', { className: 'text-xs font-bold text-slate-800', text: 'Targeted Re-Price (USD → Live AUD)' }),
        el('div', { className: 'flex items-center gap-2' }, Array.of(
          el('button', {
            disabled: !hasAnyKey,
            className: 'flex-1 py-2 rounded-xl text-xs font-bold transition ' + (hasAnyKey ? 'bg-amber-400 text-slate-950 active:opacity-90' : 'bg-slate-200 text-slate-400 cursor-not-allowed'),
            text: '🔄 Re-Price Recent',
            onclick: async () => {
              try {
                const active = (await db.items.toArray()).filter((i) => !i.isUnprocessed && !i.isSold).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
                await runBulkRepriceItems(active.slice(0, recentCount));
              } catch (err) { showToast(err.message || 'Re-price recent failed.'); }
            }
          }),
          el('span', { className: 'text-xs font-semibold text-slate-500', text: 'Items:' }),
          recentInput
        )),
        el('div', { className: 'flex items-center gap-2' }, Array.of(
          el('button', {
            disabled: !hasAnyKey,
            className: 'flex-1 py-2 rounded-xl text-xs font-bold border transition ' + (hasAnyKey ? 'bg-amber-50 border-amber-300 text-amber-950 active:bg-amber-100' : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'),
            text: '🔄 Re-Price Oldest',
            onclick: async () => {
              try {
                const active = (await db.items.toArray()).filter((i) => !i.isUnprocessed && !i.isSold).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
                await runBulkRepriceItems(active.slice(0, oldestCount));
              } catch (err) { showToast(err.message || 'Re-price oldest failed.'); }
            }
          }),
          el('span', { className: 'text-xs font-semibold text-slate-500', text: 'Items:' }),
          oldestInput
        ))
      )),
      el('div', { className: 'pt-3 border-t border-slate-100 space-y-2' }, Array.of(
        el('div', { className: 'flex items-center justify-between' }, Array.of(
          el('span', { className: 'text-xs font-bold text-slate-800', text: 'Check New AU List (RAM Releases)' }),
          el('span', { className: 'text-[10px] font-semibold text-slate-400', text: 'Since ' + (debugRamCheckedAt ? debugRamCheckedAt.slice(0, 10) : '2026-12-01') })
        )),
        el('button', {
          disabled: !hasAnyKey,
          className: 'w-full py-2.5 rounded-xl text-xs font-bold border transition ' + (hasAnyKey ? 'bg-blue-50 border-blue-200 text-blue-700 active:bg-blue-100' : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'),
          text: '🔍 Check New AU List (Preview)',
          onclick: async () => {
            try {
              showToast('Checking RAM releases...', 8000);
              const since = debugRamCheckedAt || '2026-12-01';
              const rows = await aiCheckRamReleasesPreview(since);
              const now = new Date().toISOString();
              const formatted = rows.length
                ? rows.map((r) => (r.year || '') + ' | ' + (r.denomination || '') + ' | ' + (r.name || '') + ' | ' + (r.releaseType || '')).join('\n')
                : 'No new RAM releases found since ' + since.slice(0, 10) + '.';
              await setSetting('debugRamLastCheckedAt', now);
              await setSetting('debugRamReportText', formatted);
              showToast('Found ' + rows.length + ' RAM release(s)');
              renderApp();
            } catch (err) { showToast(err.message || 'RAM preview check failed.'); }
          }
        }),
        el('textarea', {
          rows: 4,
          readonly: true,
          className: 'w-full bg-slate-50 border border-slate-200 text-slate-800 font-mono text-[10px] rounded-xl p-2.5 focus:outline-none',
          text: debugRamReport
        }),
        el('div', { className: 'flex justify-end' }, Array.of(
          el('button', {
            className: 'px-3 py-1 rounded-lg bg-slate-200 text-slate-800 text-[11px] font-bold active:scale-95 transition',
            text: '📋 Copy Report',
            onclick: async () => {
              try { await navigator.clipboard.writeText(debugRamReport); } catch (_) {}
              showToast('RAM report copied to clipboard!');
            }
          })
        ))
      ))
    )),
    el('div', { className: 'bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5' }, Array.of(
      el('div', { className: 'flex items-center justify-between' }, Array.of(
        el('div', {}, Array.of(
          el('div', { className: 'font-bold text-sm text-slate-900', text: '🐞 Debug Log' }),
          el('div', { className: 'text-[11px] font-semibold text-slate-400', text: (logLevel === 'full' ? 'Last 2 Hours (Full)' : 'Last 24 Hours (Minimal)') + ' • Version: v' + (window.APP_VERSION || '44') })
        )),

        el('button', {
          className: 'px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold active:scale-95 transition',
          text: '📋 Copy Log',
          onclick: async () => {
            const txt = await getDebugLogText();
            try { await navigator.clipboard.writeText(txt); } catch (_) {
              const ta = document.createElement('textarea');
              ta.value = txt;
              document.body.appendChild(ta);
              ta.select();
              document.execCommand('copy');
              document.body.removeChild(ta);
            }
            showToast('Debug log copied to clipboard!');
          }
        })
      )),
      el('textarea', {
        rows: 6,
        readonly: true,
        className: 'w-full bg-slate-950 text-emerald-300 font-mono text-[10px] rounded-xl p-2.5 focus:outline-none',
        text: await getDebugLogText()
      })
    ))
  ));
}

async function renderApp() {
  renderHeaderChrome();
  updateScrollTopFab();
  await updateHeaderStatus();
  const container = document.getElementById('app');
  if (!container) return;

  const topView = APP_STATE.navStack.at(-1);
  if (!topView || topView.screen !== 'editItemPhotos') APP_STATE.photoEditTargetUuid = '';
  if (topView) {
    if (topView.screen === 'editItemPhotos') { container.replaceChildren(renderAddScanView()); await startLiveCamera(); return; }
    if (topView.screen === 'editItemDetails') { container.replaceChildren(await renderEditItemDetailsView(topView.uuid)); return; }
    if (topView.screen === 'editAuEntry') { container.replaceChildren(await renderEditAuEntryView(topView.key)); return; }
    if (topView.screen === 'initDebug') { container.replaceChildren(await renderInitDebugView()); return; }
    if (topView.screen === 'itemDetail') { container.replaceChildren(await renderItemDetailView(topView.uuid)); return; }
    if (topView.screen === 'auNeeded') { container.replaceChildren(await renderAuNeededDetailView(topView.key)); return; }
    if (topView.screen === 'auStock') { container.replaceChildren(await renderAuStockView(topView.key)); return; }
    if (topView.screen === 'unprocessedQueue') { container.replaceChildren(await renderUnprocessedQueueView()); return; }
  }

  if (APP_STATE.topTab === 'add') { container.replaceChildren(renderAddScanView()); await startLiveCamera(); }
  else if (APP_STATE.topTab === 'collection') { container.replaceChildren(await renderCollectionView()); }
  else if (APP_STATE.topTab === 'checklist') { container.replaceChildren(await renderChecklistView()); }
  else if (APP_STATE.topTab === 'stats') { container.replaceChildren(await renderStatsView()); }
}

window.addEventListener('DOMContentLoaded', () => { renderApp(); });



