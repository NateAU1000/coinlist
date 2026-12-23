// db.js — IndexedDB + Unprocessed Queue + Cross-Version iCloud Sync (Part 1 of 3)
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
  if (m.includes('aluminium') || m.includes('aluminum')) {
    return 'bg-yellow-50 text-yellow-800 border-yellow-300';
  }
  if (m.includes('gold') || m.includes('ducat') || m.includes('sovereign')) {
    return 'bg-amber-100 text-amber-900 border-amber-300';
  }
  if (m.includes('cupro') || m.includes('nickel')) {
    return 'bg-zinc-100 text-zinc-700 border-zinc-300';
  }
  if (m.includes('silver')) {
    return 'bg-slate-200/80 text-slate-800 border-slate-300';
  }
  if (m.includes('bronze') || m.includes('copper')) {
    return 'bg-orange-100 text-orange-900 border-orange-300';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

function formatMoney(val) {
  const n = Math.round(Number(val) || 0);
  return '$' + n.toLocaleString('en-AU');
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

async function ensurePersistentStorage() {
  if (navigator.storage && navigator.storage.persist) {
    const isPersisted = await navigator.storage.persisted();
    if (!isPersisted) await navigator.storage.persist();
  }
}
ensurePersistentStorage();

async function saveCollectionItem(data) {
  const now = new Date().toISOString();
  if (data.id) {
    const existing = await db.items.get(data.id);
    const updated = {
      ...existing,
      ...data,
      uuid: existing.uuid || crypto.randomUUID(),
      gradeRank: parseGradeRank(data.grade ?? existing.grade),
      version: (existing.version || 1) + 1,
      updatedAt: now
    };
    await db.items.put(updated);
    return updated;
  } else {
    const record = {
      ...data,
      uuid: data.uuid || crypto.randomUUID(),
      gradeRank: parseGradeRank(data.grade),
      isSold: Boolean(data.isSold),
      isUnprocessed: Boolean(data.isUnprocessed),
      needsRegrade: Boolean(data.needsRegrade),
      version: 1,
      createdAt: now,
      updatedAt: now
    };
    const id = await db.items.add(record);
    return { ...record, id };
  }
}

async function deleteCollectionItem(uuid) {
  const item = await db.items.where('uuid').equals(uuid).first();
  if (item && item.id) {
    await db.items.delete(item.id);
  }
}
// db.js — IndexedDB + Unprocessed Queue + Cross-Version iCloud Sync (Part 1 of 3)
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
  if (m.includes('aluminium') || m.includes('aluminum')) {
    return 'bg-yellow-50 text-yellow-800 border-yellow-300';
  }
  if (m.includes('gold') || m.includes('ducat') || m.includes('sovereign')) {
    return 'bg-amber-100 text-amber-900 border-amber-300';
  }
  if (m.includes('cupro') || m.includes('nickel')) {
    return 'bg-zinc-100 text-zinc-700 border-zinc-300';
  }
  if (m.includes('silver')) {
    return 'bg-slate-200/80 text-slate-800 border-slate-300';
  }
  if (m.includes('bronze') || m.includes('copper')) {
    return 'bg-orange-100 text-orange-900 border-orange-300';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

function formatMoney(val) {
  const n = Math.round(Number(val) || 0);
  return '$' + n.toLocaleString('en-AU');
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

async function ensurePersistentStorage() {
  if (navigator.storage && navigator.storage.persist) {
    const isPersisted = await navigator.storage.persisted();
    if (!isPersisted) await navigator.storage.persist();
  }
}
ensurePersistentStorage();

async function saveCollectionItem(data) {
  const now = new Date().toISOString();
  if (data.id) {
    const existing = await db.items.get(data.id);
    const updated = {
      ...existing,
      ...data,
      uuid: existing.uuid || crypto.randomUUID(),
      gradeRank: parseGradeRank(data.grade ?? existing.grade),
      version: (existing.version || 1) + 1,
      updatedAt: now
    };
    await db.items.put(updated);
    return updated;
  } else {
    const record = {
      ...data,
      uuid: data.uuid || crypto.randomUUID(),
      gradeRank: parseGradeRank(data.grade),
      isSold: Boolean(data.isSold),
      isUnprocessed: Boolean(data.isUnprocessed),
      needsRegrade: Boolean(data.needsRegrade),
      version: 1,
      createdAt: now,
      updatedAt: now
    };
    const id = await db.items.add(record);
    return { ...record, id };
  }
}

async function deleteCollectionItem(uuid) {
  const item = await db.items.where('uuid').equals(uuid).first();
  if (item && item.id) {
    await db.items.delete(item.id);
  }
}
// ============================================================================
// db.js — Part 3A: Cross-Version iCloud Sync & Tiered Safari Share Sheet Bridge
// ============================================================================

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
    if (targetMode === 'off') {
      await setSetting('syncState', { mode: 'off', updatedAt: now });
      return 'off';
    }
    if (onProgress) onProgress('Preparing ' + targetMode.toUpperCase() + ' iCloud sync package...');
    const blob = await buildTieredSyncZipBlob(targetMode, onProgress);
    const fname = 'CoinList_Sync_' + targetMode.toUpperCase() + '.zip';
    const file = new File([blob], fname, { type: 'application/zip' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'CoinList iCloud Sync' });
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fname;
      a.click();
      URL.revokeObjectURL(url);
    }
    await setSetting('syncState', { mode: targetMode, updatedAt: now });
    await setSetting('lastBackupDate', now);
    return targetMode;
  }

  if (!iCloudDirHandle) await selectICloudFolder();
  const localSyncState = await getSetting('syncState', { mode: 'initial_install', updatedAt: '1970-01-01T00:00:00.000Z' });

  let remoteSyncState = null;
  try {
    const metaHandle = await iCloudDirHandle.getFileHandle('sync_meta.json');
    remoteSyncState = JSON.parse(await (await metaHandle.getFile()).text());
  } catch (_) {}

  let effectiveMode = targetMode;
  let effectiveUpdatedAt = now;
  if (
    targetMode === localSyncState.mode &&
    remoteSyncState &&
    (localSyncState.mode === 'initial_install' || remoteSyncState.updatedAt > localSyncState.updatedAt)
  ) {
    effectiveMode = remoteSyncState.mode;
    effectiveUpdatedAt = remoteSyncState.updatedAt;
  }

  if (onProgress) onProgress('Checking iCloud records for newer versions...');
  let remoteRows = [];
  try {
    const csvHandle = await iCloudDirHandle.getFileHandle('collection.csv');
    const parsed = Papa.parse(await (await csvHandle.getFile()).text(), { header: true, skipEmptyLines: true });
    remoteRows = parsed.data || [];
  } catch (_) {}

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
// ============================================================================
// db.js — Final Part 3B: Directory Write, Storage Estimate & ZIP Backup
// ============================================================================

  try {
    const auHandle = await iCloudDirHandle.getFileHandle('au_checklist.json');
    const remoteAu = JSON.parse(await (await auHandle.getFile()).text());
    for (const rEntry of remoteAu) {
      const lEntry = await db.auChecklist.get(rEntry.key);
      if (!lEntry || (rEntry.updatedAt || '') > (lEntry.updatedAt || '')) {
        await db.auChecklist.put(rEntry);
      }
    }
  } catch (_) {}

  if (effectiveMode === 'off') {
    if (onProgress) onProgress('Removing iCloud synced data...');
    for await (const [name] of iCloudDirHandle.entries()) {
      await iCloudDirHandle.removeEntry(name, { recursive: true }).catch(() => {});
    }
  } else {
    if (onProgress) onProgress('Writing ' + effectiveMode + ' sync to iCloud...');
    const allItems = await db.items.toArray();
    const csvHandle = await iCloudDirHandle.getFileHandle('collection.csv', { create: true });
    const csvWritable = await csvHandle.createWritable();
    await csvWritable.write(Papa.unparse(allItems.map(serializeItemRow)));
    await csvWritable.close();

    const auAll = await db.auChecklist.toArray();
    const auOutHandle = await iCloudDirHandle.getFileHandle('au_checklist.json', { create: true });
    const auOutWritable = await auOutHandle.createWritable();
    await auOutWritable.write(JSON.stringify(auAll));
    await auOutWritable.close();

    const metaHandle = await iCloudDirHandle.getFileHandle('sync_meta.json', { create: true });
    const metaWritable = await metaHandle.createWritable();
    await metaWritable.write(JSON.stringify({ mode: effectiveMode, updatedAt: effectiveUpdatedAt }));
    await metaWritable.close();

    if (effectiveMode === 'minimal') {
      await iCloudDirHandle.removeEntry('images', { recursive: true }).catch(() => {});
    } else if (imgDir) {
      const keepFiles = new Set();
      const writeB64 = async (fname, dataUrl) => {
        if (!fname || !dataUrl) return;
        keepFiles.add(fname);
        const fh = await imgDir.getFileHandle(fname, { create: true });
        const w = await fh.createWritable();
        await w.write(await (await fetch(dataUrl)).blob());
        await w.close();
      };

      for (const item of allItems) {
        const key = item.uuid || 'item_' + item.id;
        if (effectiveMode === 'partial') {
          const thumb = resolveListThumbnail(item);
          const thumbName = thumb === item.backImage ? key + '_back.jpg' : key + '_front.jpg';
          await writeB64(thumbName, thumb);
        } else if (effectiveMode === 'full') {
          await writeB64(key + '_front.jpg', item.frontImage);
          await writeB64(key + '_back.jpg', item.backImage);
          for (let i = 0; i < (item.extraImages || []).length; i++) {
            await writeB64(key + '_extra_' + (i + 1) + '.jpg', item.extraImages[i]);
          }
        }
      }

      for await (const [fname] of imgDir.entries()) {
        if (!keepFiles.has(fname)) await imgDir.removeEntry(fname).catch(() => {});
      }
    }
  }

  await setSetting('syncState', { mode: effectiveMode, updatedAt: effectiveUpdatedAt });
  await setSetting('lastBackupDate', now);
  return effectiveMode;
}

async function getStorageEstimate() {
  if (navigator.storage && navigator.storage.estimate) {
    const { usage, quota } = await navigator.storage.estimate();
    return {
      usedMB: ((usage || 0) / (1024 * 1024)).toFixed(1),
      quotaMB: ((quota || 0) / (1024 * 1024)).toFixed(0)
    };
  }
  return { usedMB: 'N/A', quotaMB: 'N/A' };
}

async function exportCollectionZip(onProgress) {
  const blob = await buildTieredSyncZipBlob('full', onProgress);
  const now = new Date().toISOString();
  await setSetting('lastBackupDate', now);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'CoinList_Backup_' + now.slice(0, 10) + '.zip';
  a.click();
  URL.revokeObjectURL(url);
}

async function importCollectionZip(file, onProgress) {
  if (onProgress) onProgress('Reading backup ZIP...');
  const zip = await JSZip.loadAsync(file);
  const csvFile = zip.file('collection.csv');
  if (!csvFile) throw new Error('Invalid backup: collection.csv not found.');

  const parsed = Papa.parse(await csvFile.async('text'), { header: true, skipEmptyLines: true });
  const auFile = zip.file('au_checklist.json');
  if (auFile) await db.auChecklist.bulkPut(JSON.parse(await auFile.async('text')));

  const readImg = async (fileName) => {
    if (!fileName) return '';
    const f = zip.file('images/' + fileName);
    return f ? 'data:image/jpeg;base64,' + (await f.async('base64')) : '';
  };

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

