// db.js — IndexedDB + Unprocessed Queue + Cross-Version iCloud Sync
const db = new Dexie('CoinListDB');

db.version(1).stores({
  items: '++id, &uuid, batchId, category, country, denomination, year, mintmark, rarity, gradeRank, valueAud, bullionAud, goldBullionAud, silverBullionAud, metal, isSold, isUnprocessed, checklistKey, setParentId, version, updatedAt, createdAt',
  auChecklist: '&key, system, denomination, year, entryType, priceAud, uncPriceAud, updatedAt',
  checklistMeta: 'key, priceAud, uncPriceAud, updatedAt',
  settings: 'key'
});

const GRADE_ORDER = {
  PO1: 1, FR2: 2, AG3: 3, G4: 4, G6: 6,
  VG8: 8, VG10: 10, F12: 12, F15: 15,
  VF20: 20, VF25: 25, VF30: 30, VF35: 35,
  EF40: 40, XF40: 40, EF45: 45, XF45: 45,
  AU50: 50, AU53: 53, AU55: 55, AU58: 58,
  MS60: 60, UNC: 60, MS61: 61, MS62: 62, MS63: 63,
  MS64: 64, MS65: 65, MS66: 66, MS67: 67, MS68: 68, MS69: 69, MS70: 70,
  PR60: 60, PROOF: 63, PR65: 65, PR68: 68, PR69: 69, PR70: 70
};

function parseGradeRank(gradeStr) {
  if (!gradeStr) return 0;
  const clean = String(gradeStr).toUpperCase().replace(/[^A-Z0-9]/g, '');
  for (const [k, v] of Object.entries(GRADE_ORDER)) {
    if (clean.includes(k)) return v;
  }
  const numMatch = clean.match(/(\d{2})/);
  return numMatch ? parseInt(numMatch[1], 10) : 10;
}

function getGradeBadgeClass(gradeStr) {
  const rank = parseGradeRank(gradeStr);
  if (rank >= 60) return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (rank >= 40) return 'bg-blue-100 text-blue-800 border-blue-200';
  if (rank >= 20) return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

function getMetalBadgeClass(metalStr) {
  const m = String(metalStr || '').toLowerCase();
  if (!m) return 'bg-slate-100 text-slate-600 border-slate-200';
  if (m.includes('aluminium') || m.includes('aluminum')) return 'bg-yellow-50 text-yellow-800 border-yellow-300';
  if (m.includes('gold') || m.includes('ducat') || m.includes('sovereign')) return 'bg-amber-100 text-amber-900 border-amber-300';
  if (m.includes('cupro') || m.includes('nickel')) return 'bg-zinc-100 text-zinc-700 border-zinc-300';
  if (m.includes('silver')) return 'bg-slate-200/80 text-slate-800 border-slate-300';
  if (m.includes('bronze') || m.includes('copper')) return 'bg-orange-100 text-orange-900 border-orange-300';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

window.LIVE_USD_TO_AUD = 1.54;
window.LIVE_GOLD_SPOT_USD = 0;
window.LIVE_SILVER_SPOT_USD = 0;

function formatMoney(usdVal) {
  const rate = Number(window.LIVE_USD_TO_AUD) || 1.54;
  const n = Math.round((Number(usdVal) || 0) * rate);
  return '$' + n.toLocaleString('en-AU');
}

function computeItemBullionUsd(item) {
  const oz = Number(item.fineWeightOz) || 0;
  if (oz <= 0) return { goldBullionUsd: 0, silverBullionUsd: 0, bullionUsd: 0 };
  const m = String(item.metal || '').toLowerCase();
  const goldSpot = Number(window.LIVE_GOLD_SPOT_USD) || 0;
  const silverSpot = Number(window.LIVE_SILVER_SPOT_USD) || 0;
  const isGold = m.includes('gold') || m.includes('ducat') || m.includes('sovereign');
  const isSilver = m.includes('silver');
  const goldBullionUsd = isGold && goldSpot > 0 ? Number((oz * goldSpot).toFixed(2)) : (Number(item.goldBullionUsd) || Number(item.goldBullionAud) || 0);
  const silverBullionUsd = isSilver && silverSpot > 0 ? Number((oz * silverSpot).toFixed(2)) : (Number(item.silverBullionUsd) || Number(item.silverBullionAud) || 0);
  const bullionUsd = Number((goldBullionUsd + silverBullionUsd).toFixed(2)) || Number(item.bullionUsd) || Number(item.bullionAud) || 0;
  return { goldBullionUsd, silverBullionUsd, bullionUsd };
}

function resolveListThumbnail(item) {
  if (item.listThumbnailOverride === 'front' && item.frontImage) return item.frontImage;
  if (item.listThumbnailOverride === 'back' && item.backImage) return item.backImage;
  if (typeof item.listThumbnailOverride === 'number' && item.extraImages && item.extraImages[item.listThumbnailOverride]) {
    return item.extraImages[item.listThumbnailOverride];
  }
  if (item.isCommemorative && item.backImage) return item.backImage;
  return item.frontImage || item.backImage || (item.extraImages && item.extraImages[0]) || '';
}

async function getSetting(key, fallback = '') {
  const row = await db.settings.get(key);
  return row ? row.value : fallback;
}

async function setSetting(key, value) {
  await db.settings.put({ key, value });
}

async function getDebugLogLevel() {
  const lvl = await getSetting('debugLogLevel', 'minimal');
  return lvl === 'full' ? 'full' : 'minimal';
}

async function logDebug(tag, message, meta = null) {
  try {
    const level = await getDebugLogLevel();
    if (level === 'minimal' && tag === 'IMG_PROBE') return;
    const now = Date.now();
    const retentionMs = level === 'full' ? (2 * 60 * 60 * 1000) : (24 * 60 * 60 * 1000);
    const cutoff = now - retentionMs;
    const raw = await getSetting('debugLogs', new Array());
    const recent = (Array.isArray(raw) ? raw : new Array()).filter((e) => (e && e.ts ? e.ts >= cutoff : false));
    const stamp = new Date(now).toTimeString().slice(0, 8);
    let detail = '';
    if (meta) {
      if (level === 'full') {
        detail = ' | ' + (typeof meta === 'string' ? meta : JSON.stringify(meta));
      } else if (typeof meta === 'string') {
        detail = ' | ' + meta.slice(0, 160);
      } else if (meta && typeof meta === 'object') {
        const slim = meta.tokens ? { tokens: meta.tokens, preview: String(meta.response || meta.preview || '').slice(0, 140) } : meta;
        detail = ' | ' + JSON.stringify(slim).slice(0, 220);
      }
    }
    recent.push({ ts: now, line: '[' + stamp + '] [' + tag + '] ' + message + detail });
    await setSetting('debugLogs', recent.slice(-400));
  } catch (_) {}
}

async function getDebugLogText() {
  const raw = await getSetting('debugLogs', new Array());
  const list = Array.isArray(raw) ? raw : new Array();
  return list.length ? list.map((e) => e.line).join('\n') : 'No debug events recorded yet.';
}


async function ensurePersistentStorage() {
  if (navigator.storage && navigator.storage.persist) {
    const isPersisted = await navigator.storage.persisted();
    if (!isPersisted) await navigator.storage.persist();
  }
}
ensurePersistentStorage();

function normalizeStandardCountry(countryStr) {
  const raw = String(countryStr || '').trim();
  if (!raw) return 'Australia';
  const low = raw.toLowerCase();
  if (low === 'usa' || low === 'u.s.a.' || low === 'u.s.' || low === 'united states' || low === 'united states of america' || low === 'american') return 'US';
  if (low === 'united kingdom' || low === 'great britain' || low === 'britain' || low === 'england' || low === 'british' || low === 'u.k.') return 'UK';
  return raw;
}

function normalizeItemStrikeAndTags(obj) {
  const isProof = Boolean(obj.isProof || /^PR\b|^PF\b|PROOF/i.test(String(obj.grade || '')));
  const isSetItem = Boolean(obj.isSetItem || obj.category === 'set');
  const isCarded = Boolean(obj.isCarded || obj.category === 'carded');
  const tagSet = new Set(Array.isArray(obj.tags) ? obj.tags.filter(Boolean) : new Array());
  tagSet.delete('Proof');
  tagSet.delete('Set');
  tagSet.delete('Carded');
  const country = normalizeStandardCountry(obj.country);
  return { ...obj, country, isProof, isSetItem, isCarded, tags: Array.from(tagSet) };
}

async function saveCollectionItem(data) {
  const now = new Date().toISOString();
  if (data.id) {
    const existing = await db.items.get(data.id);
    const merged = normalizeItemStrikeAndTags({ ...existing, ...data });
    const updated = { ...merged, uuid: existing.uuid || crypto.randomUUID(), gradeRank: parseGradeRank(merged.grade), version: (existing.version || 1) + 1, updatedAt: now };
    await db.items.put(updated);
    return updated;
  } else {
    const merged = normalizeItemStrikeAndTags(data);
    const record = { ...merged, uuid: merged.uuid || crypto.randomUUID(), gradeRank: parseGradeRank(merged.grade), isSold: Boolean(merged.isSold), isUnprocessed: Boolean(merged.isUnprocessed), needsRegrade: Boolean(merged.needsRegrade), version: 1, createdAt: now, updatedAt: now };
    const id = await db.items.add(record);
    return { ...record, id };
  }
}

async function deleteCollectionItem(uuid) {
  const item = await db.items.where('uuid').equals(uuid).first();
  if (item && item.id) await db.items.delete(item.id);
}
function serializeItemRow(item) {
  const key = item.uuid || 'item_' + item.id;
  const frontFile = item.frontImage ? key + '_front.jpg' : '';
  const backFile = item.backImage ? key + '_back.jpg' : '';
  const extraFiles = (item.extraImages || []).map((_, eIdx) => key + '_extra_' + (eIdx + 1) + '.jpg');

  return {
    uuid: key, batchId: item.batchId || '', title: item.title || '', category: item.category || 'coin',
    isCommemorative: item.isCommemorative ? 'true' : 'false',
    isProof: item.isProof ? 'true' : 'false',
    isCarded: item.isCarded ? 'true' : 'false',
    serialNumber: item.serialNumber || '',
    signatures: item.signatures || '',
    faceValueAud: Number(item.faceValueAud) || 0, country: item.country || '',
    denomination: item.denomination || '', year: item.year || '', mintmark: item.mintmark || '',
    mintmarkVerified: item.mintmarkVerified ? 'true' : 'false', mintage: item.mintage || '',
    rarity: item.rarity || 'Common', grade: item.grade || '', gradeRank: item.gradeRank || 0,
    metal: item.metal || '', fineWeightOz: item.fineWeightOz || 0,
    goldBullionAud: item.goldBullionAud || 0, silverBullionAud: item.silverBullionAud || 0,
    bullionAud: item.bullionAud || 0, valueRangeAud: item.valueRangeAud || '', valueAud: item.valueAud || 0,
    confirmedErrors: JSON.stringify(item.confirmedErrors || []),
    dismissedErrors: JSON.stringify(item.dismissedErrors || []),
    pendingErrors: JSON.stringify(item.pendingErrors || []),
    mintmarkGuide: JSON.stringify(item.mintmarkGuide || null),
    checklistKey: item.checklistKey || '', isSetItem: item.isSetItem ? 'true' : 'false',
    subItems: JSON.stringify(item.subItems || []), listThumbnailOverride: item.listThumbnailOverride ?? '',
    storageLocation: item.storageLocation || '', tags: JSON.stringify(item.tags || new Array()),
    specialDetails: item.specialDetails || '', aiNotes: item.aiNotes || '',
    originalAiIdentification: item.originalAiIdentification || '', notes: item.notes || '',
    isSold: item.isSold ? 'true' : 'false', isUnprocessed: item.isUnprocessed ? 'true' : 'false',
    needsRegrade: item.needsRegrade ? 'true' : 'false', version: item.version || 1,
    updatedAt: item.updatedAt || new Date().toISOString(), createdAt: item.createdAt || new Date().toISOString(),
    frontImageFile: frontFile, backImageFile: backFile, extraImageFiles: JSON.stringify(extraFiles)
  };
}

function hydrateItemFromRow(row, local, frontImage, backImage, extraImages) {
  return {
    ...(local || {}), uuid: row.uuid, batchId: row.batchId || '', title: row.title || '',
    category: row.category || 'coin', isCommemorative: row.isCommemorative === 'true',
    isProof: row.isProof === 'true', isCarded: row.isCarded === 'true',
    serialNumber: row.serialNumber || '', signatures: row.signatures || '',
    faceValueAud: Number(row.faceValueAud) || 0,
    country: row.country || '', denomination: row.denomination || '', year: row.year || '',
    mintmark: row.mintmark || '', mintmarkVerified: row.mintmarkVerified === 'true',
    mintage: row.mintage || '', rarity: row.rarity || 'Common', grade: row.grade || '',
    gradeRank: Number(row.gradeRank) || parseGradeRank(row.grade), metal: row.metal || '',
    fineWeightOz: Number(row.fineWeightOz) || 0, goldBullionAud: Number(row.goldBullionAud) || 0,
    silverBullionAud: Number(row.silverBullionAud) || 0, bullionAud: Number(row.bullionAud) || 0,
    valueRangeAud: row.valueRangeAud || '', valueAud: Number(row.valueAud) || 0,
    confirmedErrors: JSON.parse(row.confirmedErrors || '[]'),
    dismissedErrors: JSON.parse(row.dismissedErrors || '[]'),
    pendingErrors: JSON.parse(row.pendingErrors || '[]'),
    mintmarkGuide: JSON.parse(row.mintmarkGuide || 'null'),
    checklistKey: row.checklistKey || '', isSetItem: row.isSetItem === 'true',
    subItems: JSON.parse(row.subItems || '[]'),
    listThumbnailOverride: row.listThumbnailOverride === '' ? '' : (isNaN(Number(row.listThumbnailOverride)) ? row.listThumbnailOverride : Number(row.listThumbnailOverride)),
    storageLocation: row.storageLocation || '', tags: JSON.parse(row.tags || '[]'),
    specialDetails: row.specialDetails || '', aiNotes: row.aiNotes || '',
    originalAiIdentification: row.originalAiIdentification || '', notes: row.notes || '',
    isSold: row.isSold === 'true', isUnprocessed: row.isUnprocessed === 'true',
    needsRegrade: row.needsRegrade === 'true', version: Number(row.version) || 1,
    updatedAt: row.updatedAt || new Date().toISOString(), createdAt: row.createdAt || new Date().toISOString(),
    frontImage, backImage, extraImages
  };
}

let iCloudDirHandle = null;

async function selectICloudFolder() {
  if (!window.showDirectoryPicker) {
    throw new Error('iOS Safari restricts direct folder picking — tap Sync Now to save a tiered sync ZIP straight to iCloud Drive via Share Sheet.');
  }
  iCloudDirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
  await setSetting('iCloudFolderName', iCloudDirHandle.name || 'CoinList_Sync');
  return iCloudDirHandle.name;
}

async function buildTieredSyncZipBlob(mode, onProgress) {
  const zip = new JSZip();
  const imgFolder = zip.folder('images');
  const items = await db.items.toArray();
  const auChecklist = await db.auChecklist.toArray();
  const now = new Date().toISOString();

  const csvRows = items.map((item, idx) => {
    if (onProgress) onProgress('Packing ' + (idx + 1) + ' of ' + items.length + '...');
    const row = serializeItemRow(item);
    if (mode === 'partial') {
      const thumb = resolveListThumbnail(item);
      const fname = thumb === item.backImage ? row.backImageFile : row.frontImageFile;
      if (thumb && fname) imgFolder.file(fname, thumb.split(',')[1], { base64: true });
    } else if (mode === 'full') {
      if (item.frontImage) imgFolder.file(row.frontImageFile, item.frontImage.split(',')[1], { base64: true });
      if (item.backImage) imgFolder.file(row.backImageFile, item.backImage.split(',')[1], { base64: true });
      (item.extraImages || []).forEach((b64, eIdx) => {
        const key = item.uuid || 'item_' + item.id;
        imgFolder.file(key + '_extra_' + (eIdx + 1) + '.jpg', b64.split(',')[1], { base64: true });
      });
    }
    return row;
  });

  zip.file('collection.csv', Papa.unparse(csvRows));
  zip.file('au_checklist.json', JSON.stringify(auChecklist));
  zip.file('sync_meta.json', JSON.stringify({ mode, updatedAt: now }));
  return await zip.generateAsync({ type: 'blob' });
}
async function performVersionedICloudSync(targetMode, onProgress) {
  const now = new Date().toISOString();
  if (!window.showDirectoryPicker) {
    if (targetMode === 'off') { await setSetting('syncState', { mode: 'off', updatedAt: now }); return 'off'; }
    if (onProgress) onProgress('Preparing ' + targetMode.toUpperCase() + ' iCloud sync package...');
    const blob = await buildTieredSyncZipBlob(targetMode, onProgress);
    const fname = 'CoinList_Sync_' + targetMode.toUpperCase() + '.zip';
    const file = new File([blob], fname, { type: 'application/zip' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'CoinList iCloud Sync' });
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fname; a.click();
      URL.revokeObjectURL(url);
    }
    await setSetting('syncState', { mode: targetMode, updatedAt: now });
    await setSetting('lastBackupDate', now);
    return targetMode;
  }

  if (!iCloudDirHandle) await selectICloudFolder();
  const localSyncState = await getSetting('syncState', { mode: 'initial_install', updatedAt: '1970-01-01T00:00:00.000Z' });
  let remoteSyncState = null;
  try { remoteSyncState = JSON.parse(await (await (await iCloudDirHandle.getFileHandle('sync_meta.json')).getFile()).text()); } catch (_) {}

  let effectiveMode = targetMode;
  let effectiveUpdatedAt = now;
  if (targetMode === localSyncState.mode && remoteSyncState && (localSyncState.mode === 'initial_install' || remoteSyncState.updatedAt > localSyncState.updatedAt)) {
    effectiveMode = remoteSyncState.mode;
    effectiveUpdatedAt = remoteSyncState.updatedAt;
  }

  let remoteRows = [];
  try { remoteRows = Papa.parse(await (await (await iCloudDirHandle.getFileHandle('collection.csv')).getFile()).text(), { header: true, skipEmptyLines: true }).data || []; } catch (_) {}
  let imgDir = null;
  try { imgDir = await iCloudDirHandle.getDirectoryHandle('images', { create: true }); } catch (_) {}
  const readRemoteImg = async (fname) => {
    if (!fname || !imgDir) return '';
    try { return await fileToDataUrl(await (await imgDir.getFileHandle(fname)).getFile()); } catch (_) { return ''; }
  };

  for (const row of remoteRows) {
    if (!row.uuid) continue;
    const local = await db.items.where('uuid').equals(row.uuid).first();
    const remoteVer = Number(row.version) || 1;
    const localVer = local ? Number(local.version) || 1 : 0;
    if (!local || remoteVer > localVer || (remoteVer === localVer && row.updatedAt > (local.updatedAt || ''))) {
      const frontImage = (await readRemoteImg(row.frontImageFile)) || (local && local.frontImage) || '';
      const backImage = (await readRemoteImg(row.backImageFile)) || (local && local.backImage) || '';
      const extraNames = JSON.parse(row.extraImageFiles || '[]');
      const extraImages = [];
      for (let i = 0; i < extraNames.length; i++) {
        const img = (await readRemoteImg(extraNames[i])) || (local && local.extraImages && local.extraImages[i]) || '';
        if (img) extraImages.push(img);
      }
      await db.items.put(hydrateItemFromRow(row, local, frontImage, backImage, extraImages));
    }
  }

  try {
    const remoteAu = JSON.parse(await (await (await iCloudDirHandle.getFileHandle('au_checklist.json')).getFile()).text());
    let populatedCount = 0;
    for (const rEntry of remoteAu) {
      if (rEntry.mintage) populatedCount++;
      const lEntry = await db.auChecklist.get(rEntry.key);
      if (!lEntry || (rEntry.updatedAt || '') > (lEntry.updatedAt || '')) await db.auChecklist.put(rEntry);
    }
    if (populatedCount >= 50) await setSetting('auListPreloadedAt', now);
  } catch (_) {}

  if (effectiveMode === 'off') {
    for await (const [name] of iCloudDirHandle.entries()) await iCloudDirHandle.removeEntry(name, { recursive: true }).catch(() => {});
  } else {
    const allItems = await db.items.toArray();
    const wCsv = await (await iCloudDirHandle.getFileHandle('collection.csv', { create: true })).createWritable();
    await wCsv.write(Papa.unparse(allItems.map(serializeItemRow))); await wCsv.close();
    const wAu = await (await iCloudDirHandle.getFileHandle('au_checklist.json', { create: true })).createWritable();
    await wAu.write(JSON.stringify(await db.auChecklist.toArray())); await wAu.close();
    const wMeta = await (await iCloudDirHandle.getFileHandle('sync_meta.json', { create: true })).createWritable();
    await wMeta.write(JSON.stringify({ mode: effectiveMode, updatedAt: effectiveUpdatedAt })); await wMeta.close();

    if (effectiveMode === 'minimal') {
      await iCloudDirHandle.removeEntry('images', { recursive: true }).catch(() => {});
    } else if (imgDir) {
      const keepFiles = new Set();
      const writeB64 = async (fname, dataUrl) => {
        if (!fname || !dataUrl) return;
        keepFiles.add(fname);
        const w = await (await imgDir.getFileHandle(fname, { create: true })).createWritable();
        await w.write(await (await fetch(dataUrl)).blob()); await w.close();
      };
      for (const item of allItems) {
        const key = item.uuid || 'item_' + item.id;
        if (effectiveMode === 'partial') {
          const thumb = resolveListThumbnail(item);
          await writeB64(thumb === item.backImage ? key + '_back.jpg' : key + '_front.jpg', thumb);
        } else if (effectiveMode === 'full') {
          await writeB64(key + '_front.jpg', item.frontImage);
          await writeB64(key + '_back.jpg', item.backImage);
          for (let i = 0; i < (item.extraImages || []).length; i++) await writeB64(key + '_extra_' + (i + 1) + '.jpg', item.extraImages[i]);
        }
      }
      for await (const [fname] of imgDir.entries()) if (!keepFiles.has(fname)) await imgDir.removeEntry(fname).catch(() => {});
    }
  }
  await setSetting('syncState', { mode: effectiveMode, updatedAt: effectiveUpdatedAt });
  await setSetting('lastBackupDate', now);
  return effectiveMode;
}

async function getStorageEstimate() {
  if (navigator.storage && navigator.storage.estimate) {
    const { usage, quota } = await navigator.storage.estimate();
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    return { usedMB: ((usage || 0) / (1024 * 1024)).toFixed(1), quotaMB: ((quota || 0) / (1024 * 1024)).toFixed(0), persisted };
  }
  return { usedMB: 'N/A', quotaMB: 'N/A', persisted: false };
}

async function exportCollectionZip(onProgress) {
  const blob = await buildTieredSyncZipBlob('full', onProgress);
  const now = new Date().toISOString();
  await setSetting('lastBackupDate', now);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'CoinList_Backup_' + now.slice(0, 10) + '.zip'; a.click();
  URL.revokeObjectURL(url);
}

async function importCollectionZip(file, onProgress) {
  const zip = await JSZip.loadAsync(file);
  const csvFile = zip.file('collection.csv');
  if (!csvFile) throw new Error('Invalid backup: collection.csv not found.');
  const parsed = Papa.parse(await csvFile.async('text'), { header: true, skipEmptyLines: true });
  const auFile = zip.file('au_checklist.json');
  if (auFile) {
    const importedAu = JSON.parse(await auFile.async('text'));
    await db.auChecklist.bulkPut(importedAu);
    if (importedAu.filter((e) => e.mintage).length >= 50) {
      await setSetting('auListPreloadedAt', new Date().toISOString());
    }
  }
  const readImg = async (fn) => { const f = fn ? zip.file('images/' + fn) : null; return f ? 'data:image/jpeg;base64,' + (await f.async('base64')) : ''; };

  for (let i = 0; i < parsed.data.length; i++) {
    const row = parsed.data[i];
    if (onProgress) onProgress('Restoring ' + (i + 1) + ' of ' + parsed.data.length + '...');
    const uuid = row.uuid || crypto.randomUUID();
    const existing = await db.items.where('uuid').equals(uuid).first();
    const incomingVer = Number(row.version) || 1;
    if (existing && (Number(existing.version) || 1) > incomingVer) continue;
    const frontImage = (await readImg(row.frontImageFile)) || (existing && existing.frontImage) || '';
    const backImage = (await readImg(row.backImageFile)) || (existing && existing.backImage) || '';
    const extraNames = JSON.parse(row.extraImageFiles || '[]');
    const extraImages = [];
    for (let j = 0; j < extraNames.length; j++) {
      const img = (await readImg(extraNames[j])) || (existing && existing.extraImages && existing.extraImages[j]) || '';
      if (img) extraImages.push(img);
    }
    await db.items.put(hydrateItemFromRow({ ...row, uuid }, existing, frontImage, backImage, extraImages));
  }
}
