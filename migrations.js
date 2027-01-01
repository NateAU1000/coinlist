function ensureMigrationsLoaded() {
  if (typeof runCoinListV45Migration === 'function') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = './migrations.js?v=' + (window.APP_VERSION || '45');
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load migrations.js'));
    document.body.appendChild(s);
  });
}

async function downloadAndCompressAuImageUrl(url) {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl || !cleanUrl.startsWith('http')) return '';
  if (cleanUrl.startsWith('data:image/')) return cleanUrl;

  const drawResized = (img) => {
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    if (w < 40 || h < 40) return '';
    const isRoughlySquare = (Math.abs(w - h) / Math.max(w, h)) <= 0.18;
    const maxLongEdge = isRoughlySquare ? 900 : 1800;
    const longEdge = Math.max(w, h);
    const scale = longEdge > maxLongEdge ? (maxLongEdge / longEdge) : 1;
    const outW = Math.max(40, Math.round(w * scale));
    const outH = Math.max(40, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2C313A';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(img, 0, 0, outW, outH);
    return canvas.toDataURL('image/jpeg', 0.88);
  };

  try {
    const res = await fetch(cleanUrl, { mode: 'cors' });
    if (res.ok) {
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      try {
        const img = await loadImage(objUrl);
        const dataUrl = drawResized(img);
        if (dataUrl) return dataUrl;
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }
  } catch (_) {}

  try {
    const img = await new Promise((resolve, reject) => {
      const elImg = new Image();
      elImg.crossOrigin = 'anonymous';
      const t = setTimeout(() => { elImg.src = ''; reject(new Error('timeout')); }, 9000);
      elImg.onload = () => { clearTimeout(t); resolve(elImg); };
      elImg.onerror = () => { clearTimeout(t); reject(new Error('onerror')); };
      elImg.src = cleanUrl;
    });
    return drawResized(img);
  } catch (_) {
    return '';
  }
}

async function runCoinListV45Migration() {
  if (!db || !db.auChecklist) {
    localStorage.setItem('coinlist_migrated_v45', '1');
    return;
  }
  const existing = await db.auChecklist.toArray();
  const nowIso = new Date().toISOString();

  const nonExistentKeys = new Set(Array.of(
    'AU_UNC_SET_1967', 'AU_UNC_SET_1968',
    'AU_PRF_SET_1967', 'AU_PRF_SET_1968',
    'AU_PRF_BABY_1995', 'AU_PRF_BABY_2000', 'AU_PRF_BABY_2005',
    'AU_UNC_SET_2001_2001_CENTENARY_OF_FEDERA_0',
    'AU_UNC_SET_2019_2019_GREAT_AUSSIE_COIN_H_1',
    'AU_UNC_SET_2024_2024_BLUEY_DOLLARBUCKS_U_5',
    'AU_UNC_D5_2014_2014_5_CENTENARY_OF_ANZA_28',
    'AU_UNC_D5_2016_2016_5_LEST_WE_FORGET_TR_31',
    'AU_PRF_SET_2023_2023_THE_ROYAL_LADIES_QU_57',
    'AU_PRF_SET_2024_2024_THE_ROYAL_LADIES_25_58',
    'AU_PRF_SET_1997_1997_2000_SYDNEY_2000_OL_59'
  ));

  const preservedMetaByLabel = new Map();
  const keysToDelete = new Array();

  for (const row of existing) {
    const lowLabel = String(row.label || '').toLowerCase();
    const isNonExistent =
      nonExistentKeys.has(row.key) ||
      /196[78]\s+ram\s+(uncirculated|proof)/i.test(lowLabel) ||
      /(1995|2000|2005)\s+ram\s+baby\s+proof/i.test(lowLabel) ||
      /(2023|2024)\s+the\s+royal\s+ladies/i.test(lowLabel) ||
      /1997-2000\s+sydney\s+2000\s+olympic\s+games\s+\$20\s+silver\s+proof\s+collection/i.test(lowLabel) ||
      /2019\s+great\s+aussie\s+coin\s+hunt\s+1\s+uncirculated/i.test(lowLabel) ||
      /2024\s+bluey\s+dollarbucks\s+uncirculated\s+3-coin/i.test(lowLabel) ||
      /2001\s+centenary\s+of\s+federation\s+20-coin\s+uncirculated/i.test(lowLabel);

    if (isNonExistent) {
      keysToDelete.push(row.key);
      continue;
    }

    if (row.manualHave || row.linkedItemUuid || row.mintage || row.howToSpot || row.aiNotes) {
      preservedMetaByLabel.set(row.system + '|' + row.year + '|' + row.denomination, {
        manualHave: Boolean(row.manualHave),
        linkedItemUuid: row.linkedItemUuid || '',
        mintage: row.mintage || '',
        designer: row.designer || '',
        howToSpot: row.howToSpot || '',
        aiNotes: row.aiNotes || '',
        priceAud: row.priceAud,
        uncPriceAud: row.uncPriceAud
      });
    }

    if (typeof AU_CATALOG_MAP !== 'undefined' && !AU_CATALOG_MAP[row.key] && !row.isCustomScanned) {
      keysToDelete.push(row.key);
    }
  }

  if (keysToDelete.length) {
    await db.auChecklist.bulkDelete(keysToDelete);
  }

  const remaining = await db.auChecklist.toArray();
  const remMap = new Map(remaining.map((r) => Array.of(r.key, r)));
  const cleanedUpserts = new Array();

  for (const row of remaining) {
    const cat = (typeof AU_CATALOG_MAP !== 'undefined') ? AU_CATALOG_MAP[row.key] : null;
    const defaultImg = cat
      ? cat.image
      : (getStandardCoinAssetPath(row.denomination, row.year) || row.fallbackImage || buildCoinSvg({ denom: row.denomination, label: row.year, sub: row.shortLabel || row.label }));
    cleanedUpserts.push({
      ...row,
      label: cat ? cat.label : row.label,
      shortLabel: cat ? cat.shortLabel : row.shortLabel,
      composition: cat ? cat.composition : row.composition,
      detailPhotos: new Array(),
      image: defaultImg,
      fallbackImage: cat ? cat.fallbackImage : (row.fallbackImage || defaultImg),
      updatedAt: nowIso
    });
  }

  if (typeof AU_CATALOG !== 'undefined') {
    for (const catEntry of AU_CATALOG) {
      if (remMap.has(catEntry.key)) continue;
      const saved = preservedMetaByLabel.get(catEntry.system + '|' + catEntry.year + '|' + catEntry.denomination);
      cleanedUpserts.push({
        ...catEntry,
        manualHave: saved ? saved.manualHave : false,
        linkedItemUuid: saved ? saved.linkedItemUuid : '',
        mintage: (saved && saved.mintage) || catEntry.mintage || '',
        designer: (saved && saved.designer) || catEntry.designer || '',
        howToSpot: (saved && saved.howToSpot) || catEntry.howToSpot || '',
        aiNotes: (saved && saved.aiNotes) || '',
        priceAud: (saved && saved.priceAud) || catEntry.priceAud,
        uncPriceAud: (saved && saved.uncPriceAud) || catEntry.uncPriceAud,
        detailPhotos: new Array(),
        updatedAt: nowIso
      });
    }
  }

  if (cleanedUpserts.length) {
    await db.auChecklist.bulkPut(cleanedUpserts);
  }
  localStorage.setItem('coinlist_migrated_v45', '1');
}
const VERIFIED_NUMISTA_IMAGE_SEED = Array.of(
  'AU_PRE_FLORIN_1927,https://numista.com',
  'AU_PRE_FLORIN_1934,https://numista.com',
  'AU_PRE_FLORIN_1951,https://numista.com',
  'AU_PRE_FLORIN_1954,https://numista.com',
  'AU_DEC_50C_1970_BICENTENARY_OF_CAPTAIN_JAM_0,https://numista.com',
  'AU_DEC_50C_1977_SILVER_JUBILEE_OF_QUEEN_EL_1,https://numista.com',
  'AU_DEC_50C_1981_ROYAL_WEDDING_OF_PRINCE_CH_2,https://numista.com',
  'AU_DEC_50C_1982_XII_COMMONWEALTH_GAMES_3,https://numista.com',
  'AU_DEC_50C_1988_AUSTRALIAN_BICENTENARY_4,https://numista.com'
);

function convertNumistaThumbToOriginal(rawUrl) {
  return String(rawUrl || '')
    .trim()
    .replace(/-[^/]+\.webp(\?.*)?$/i, '-original.jpg');
}

function parseNumistaHtmlOrCsvPairs(rawInput) {
  const text = String(rawInput || '').trim();
  const pairsByKey = new Map();
  if (!text) return pairsByKey;

  if (text.includes('<img') || text.includes('https://numista.com')) {
    const imgRegex = /<img[^>]+src=["']([^"']+numista\.com\/catalogue\/photos\/[^"']+)["'][^>]*>/gi;
    const allUrls = new Array();
    let m;
    while ((m = imgRegex.exec(text)) !== null) {
      allUrls.push(convertNumistaThumbToOriginal(m[1]));
    }
    for (let i = 0; i < allUrls.length; i++) {
      const u = allUrls[i];
      if (!u.startsWith('http')) continue;
      if (!pairsByKey.has('RAW_' + i)) pairsByKey.set('RAW_' + i, Array.of(u));
    }
  }

  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l && !l.toLowerCase().startsWith('key,'));
  for (const line of lines) {
    const cols = line.split(',').map((c) => c.trim().replace(/^["']|["']$/g, ''));
    if (cols.length >= 2 && cols[0].startsWith('AU_')) {
      const urls = cols.slice(1).map(convertNumistaThumbToOriginal).filter((u) => u.startsWith('http'));
      if (urls.length) pairsByKey.set(cols[0], urls);
    }
  }
  return pairsByKey;
}

async function importAuImagesFromCsvOrNumista(rawText, onProgress) {
  const inputText = String(rawText || '').trim() || VERIFIED_NUMISTA_IMAGE_SEED.join('\n');
  const map = parseNumistaHtmlOrCsvPairs(inputText);
  const catalog = await getLiveAuChecklist();
  const catByKey = new Map(catalog.map((c) => Array.of(c.key, c)));
  let updated = 0;
  let idx = 0;

  for (const [key, urls] of map.entries()) {
    idx++;
    const entry = catByKey.get(key);
    if (!entry) continue;
    if (onProgress) onProgress('Downloading image ' + idx + ' of ' + map.size + ' (' + entry.shortLabel + ')...');
    const localPhotos = new Array();
    for (const u of urls.slice(0, 4)) {
      const dataUrl = await downloadAndCompressAuImageUrl(u);
      if (dataUrl) localPhotos.push(dataUrl);
    }
    if (localPhotos.length) {
      await db.auChecklist.put({
        ...entry,
        detailPhotos: localPhotos,
        image: localPhotos.at(0),
        updatedAt: new Date().toISOString()
      });
      updated++;
    }
  }
  return updated;
}
