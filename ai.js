// ai.js — Google Gemini API Service for CoinList (Updated Model Fallback — Part 1 of 3)

const GEMINI_MODELS = ['gemini-3-flash-preview', 'gemini-flash-latest', 'gemini-2.5-flash-lite'];

async function callGemini({ prompt, images = [], jsonMode = true }) {
  const apiKey = await getSetting('geminiApiKey', '');
  if (!apiKey) {
    throw new Error('Missing Google AI API key. Tap the blue gear icon (top right) to add your free key.');
  }

  const parts = [{ text: prompt }];
  for (const dataUrl of images) {
    if (!dataUrl) continue;
    const [meta, b64] = dataUrl.split(',');
    const mimeMatch = meta.match(/:(.*?);/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    parts.push({ inline_data: { mime_type: mimeType, data: b64 } });
  }

  const host = ['generativelanguage', 'googleapis', 'com'].join('.');
  let lastError = null;

  for (let i = 0; i < GEMINI_MODELS.length; i++) {
    const model = GEMINI_MODELS[i];
    const endpoint = 'https://' + host + '/v1beta/models/' +
      model + ':generateContent?key=' + encodeURIComponent(apiKey);

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          temperature: 0.2,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {})
        }
      })
    });

    if (res.ok) {
      const json = await res.json();
      const text = (json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts && json.candidates[0].content.parts[0] && json.candidates[0].content.parts[0].text) || '';
      return jsonMode ? JSON.parse(text) : text;
    }

    const errText = await res.text();
    lastError = new Error('Gemini API Error (' + res.status + '): ' + errText.slice(0, 140));
    if (res.status !== 404) throw lastError;
  }

  throw lastError;
}

async function aiIdentifyItem({ frontImage, backImage, extraImages = [], subjectType = 'coin' }) {
  const sideCount = [frontImage, backImage].filter(Boolean).length;
  const sideNote = sideCount === 1
    ? 'SINGLE-SIDE photo (infer full coin/note identity from the visible side, and set mintmarkVerified=false if the mintmark normally appears on the unphotographed side)'
    : 'photo(s)';

  const prompt = [
    'You are an expert numismatist specializing in Australian and world coins, banknotes, RAM proof/mint sets, First Day Covers (PNCs), and gold trade coins (such as Austrian ducats).',
    'Analyze the provided ' + sideNote + '. Subject mode selected by user: ' + subjectType + '.',
    'Also determine exact clockwise rotation corrections in degrees (-180 to 180) so that:',
    '- Coins are rotated upright (monarch portrait, coat of arms, or date right-way-up).',
    '- Banknotes are rotated horizontal, level, and right-way-up.',
    '- Sets/boxes/certificates are only fine-leveled so edges sit square without flipping vertical boxes sideways.',
    'Return JSON with this exact schema:',
    '{',
    '  "title": "Full descriptive name e.g. 1934-35 Australia Florin or 1915 Austrian 4 Ducat",',
    '  "category": "coin | banknote | set | pnc | trade_coin",',
    '  "isCommemorative": true,',
    '  "country": "Australia or country name",',
    '  "denomination": "e.g. 50c, $1, Penny, Florin, 10 Dollars, 4 Ducat",',
    '  "year": "YYYY or range",',
    '  "mintmark": "Detected mintmark or None or Unknown",',
    '  "mintmarkVerified": true,',
    '  "frontRotationDeg": 0,',
    '  "backRotationDeg": 0,',
    '  "extraImageTypes": ["coin_closeup | banknote_closeup | banknote_or_set | packaging"],',
    '  "mintmarkGuide": {',
    '    "summary": "Where to look for mintmarks on this issue (empty if mintmarkVerified is true)",',
    '    "options": ["None (Canberra)", "M (Melbourne)", "S (Sydney)", "P (Perth)"],',
    '    "svgDiagram": ""',
    '  },',
    '  "mintage": "Official mintage figure as string e.g. 54,000",',
    '  "rarity": "Common | Scarce | Rare | Key Date",',
    '  "grade": "Estimated Sheldon/Australian grade e.g. VF 30 or AU 58 or MS 63",',
    '  "metal": "e.g. .925 Silver, .986 Gold, Cupro-Nickel, Aluminium-Bronze, Polymer",',
    '  "fineWeightOz": 0.0,',
    '  "goldBullionAud": 0.0,',
    '  "silverBullionAud": 0.0,',
    '  "bullionAud": 0.0,',
    '  "valueAud": 0.0,',
    '  "checklistKey": "If Australian circulated coin, exact key e.g. AU_DEC_50C_1966_ROUND else empty string",',
    '  "subItems": [',
    '    { "title": "Individual coin inside set if category is set", "denomination": "", "year": "", "checklistKey": "" }',
    '  ],',
    '  "pendingErrors": [',
    '    {',
    '      "id": "unique_slug",',
    '      "name": "Known error or variety name for this exact year/denomination",',
    '      "description": "Clear visual description of how to spot this error",',
    '      "valuePremiumAud": "+$50",',
    '      "svgDiagram": ""',
    '    }',
    '  ],',
    '  "notes": "Key historical or numismatic notes"',
    '}',
    'Calculate all prices and live gold/silver spot melt values in Australian Dollars (AUD).'
  ].join('\n');

  const images = [frontImage, backImage, ...extraImages.slice(0, 4)].filter(Boolean);
  return await callGemini({ prompt, images, jsonMode: true });
}
// ============================================================================
// ai.js — Part 2 of 3: Unified Re-Grade/Re-Price & Global Collection Re-Price
// ============================================================================

async function aiRegradeAndRepriceItem(item) {
  const images = [item.frontImage, item.backImage, ...(item.extraImages || [])].filter(Boolean);
  const confirmedErrText = (item.confirmedErrors || [])
    .map((e) => e.name + (e.description ? ' (' + e.description + ')' : ''))
    .join('; ') || 'None';

  const prompt = [
    'Re-grade AND re-price this numismatic item using all provided photos AND the owner-confirmed facts below.',
    'TREAT ALL OWNER-CONFIRMED FACTS AS UNDISPUTED GROUND TRUTH:',
    '- Item: ' + item.title + ' (' + item.country + ', ' + item.year + ', ' + item.denomination + ')',
    '- Confirmed Mintmark: ' + (item.mintmarkVerified ? item.mintmark : (item.mintmark || 'Unverified')),
    '- Confirmed Errors/Varieties: ' + confirmedErrText,
    '- Special Details (error notes, cleaning, damage, or forgery/counterfeit status): ' + (item.specialDetails || 'None'),
    '- Metal & Fine Precious Metal Weight: ' + (item.metal || 'Unknown') + ', ' + (item.fineWeightOz || 0) + ' troy oz',
    'If Special Details indicate the item is a forgery/counterfeit, classify grade as Counterfeit and value strictly as a collectible forgery (set bullionAud to 0 unless precious metal is explicitly confirmed).',
    'Return JSON:',
    '{',
    '  "grade": "Updated grade e.g. AU 58 or MS 63",',
    '  "mintage": "' + (item.mintage || 'Updated official mintage') + '",',
    '  "rarity": "Common | Scarce | Rare | Key Date",',
    '  "goldBullionAud": 0.0,',
    '  "silverBullionAud": 0.0,',
    '  "bullionAud": 0.0,',
    '  "valueAud": 0.0,',
    '  "notes": "Updated concise grading & valuation note"',
    '}',
    'Calculate all dollar values in AUD using current live gold/silver spot prices.'
  ].join('\n');

  return await callGemini({ prompt, images, jsonMode: true });
}

async function aiBulkRevalueCollection(items, onProgress) {
  const activeItems = items.filter((i) => !i.isSold);
  if (!activeItems.length) return [];

  const updates = [];
  for (let i = 0; i < activeItems.length; i += 15) {
    const chunk = activeItems.slice(i, i + 15);
    if (onProgress) {
      onProgress('Re-pricing ' + (i + 1) + '–' + Math.min(i + 15, activeItems.length) + ' of ' + activeItems.length + '...');
    }

    const summaryList = chunk.map((it) => ({
      uuid: it.uuid,
      title: it.title,
      year: it.year,
      denomination: it.denomination,
      confirmedMintmark: it.mintmarkVerified ? it.mintmark : (it.mintmark || 'Unverified'),
      grade: it.grade,
      metal: it.metal,
      fineWeightOz: it.fineWeightOz || 0,
      confirmedErrors: (it.confirmedErrors || []).map((e) => e.name),
      specialDetails: it.specialDetails || ''
    }));

    const prompt = [
      'Using live gold and silver spot prices in AUD and current numismatic market prices in AUD, recalculate goldBullionAud, silverBullionAud, bullionAud (total precious melt), and valueAud (numismatic value) for each item below. Respect confirmedMintmark, confirmedErrors, and specialDetails (such as forgery status) as hard facts:',
      JSON.stringify(summaryList),
      'Return JSON array:',
      '[{ "uuid": "...", "goldBullionAud": 0.0, "silverBullionAud": 0.0, "bullionAud": 0.0, "valueAud": 0.0 }]'
    ].join('\n');

    const res = await callGemini({ prompt, images: [], jsonMode: true });
    if (Array.isArray(res)) updates.push(...res);
  }
  return updates;
}
// ============================================================================
// ai.js — Final Part 3 of 3: Noodling Check, Needed Specs & AU Refresh
// ============================================================================

async function aiNoodleCheck({ snapshotImage, denomination, ownedItems, catalogEntries }) {
  const prompt = [
    'You are helping an Australian coin collector noodle through circulated ' + denomination + ' coins.',
    'From this single photo, identify the exact year, design/commemorative name, mintmark (if visible), any obvious error/variety, and estimated grade.',
    'Return JSON:',
    '{',
    '  "year": "YYYY",',
    '  "design": "Standard or commemorative design name",',
    '  "mintmark": "Detected mintmark or None or Unknown",',
    '  "grade": "Estimated grade e.g. VF 30 or AU 55",',
    '  "rarity": "Common | Scarce | Rare | Key Date",',
    '  "errorSpotted": "Name of error if visible, else empty string",',
    '  "estimatedValueAud": 0.0',
    '}'
  ].join('\n');

  const detected = await callGemini({ prompt, images: [snapshotImage], jsonMode: true });
  const newRank = parseGradeRank(detected.grade);

  const matchingCatalog = catalogEntries.filter(
    (c) => c.denomination.toLowerCase() === denomination.toLowerCase() && String(c.year) === String(detected.year)
  );
  const matchingOwned = ownedItems.filter(
    (it) => !it.isSold && (it.denomination || '').toLowerCase() === denomination.toLowerCase() && String(it.year) === String(detected.year)
  );

  const ownedKeys = new Set(matchingOwned.map((m) => m.checklistKey));
  const unownedSpecialVariants = matchingCatalog.filter(
    (c) => !ownedKeys.has(c.key) && (c.entryType === 'error' || c.entryType === 'mintmark' || c.entryType === 'commemorative')
  );

  let flag = 'SKIP';
  let reason = 'Already owned at equal or higher grade';
  let bestOwnedGrade = 'None';

  if (matchingOwned.length === 0) {
    flag = 'NEEDED';
    reason = 'Missing ' + detected.year + ' ' + denomination + ' from AU List';
  } else {
    matchingOwned.sort((a, b) => (b.gradeRank || 0) - (a.gradeRank || 0));
    bestOwnedGrade = matchingOwned[0].grade || 'Unknown';
    if (detected.errorSpotted || detected.rarity === 'Rare' || detected.rarity === 'Key Date' || Number(detected.estimatedValueAud) >= 15) {
      flag = 'RARE';
      reason = detected.errorSpotted ? 'Possible Error: ' + detected.errorSpotted : 'High Value / ' + detected.rarity + ' issue';
    } else if (newRank > (matchingOwned[0].gradeRank || 0)) {
      flag = 'UPGRADE';
      reason = 'Higher grade (' + detected.grade + ') than your best (' + bestOwnedGrade + ')';
    } else if (unownedSpecialVariants.length > 0) {
      flag = 'POTENTIAL';
      reason = 'Check for needed variant: ' + unownedSpecialVariants.map((v) => v.shortLabel).join(', ');
    }
  }
  return { ...detected, flag, reason, bestOwnedGrade };
}

async function aiFetchNeededCoinSpecs(entry) {
  const prompt = [
    'Provide accurate numismatic reference details for this Australian circulated coin:',
    'System: ' + entry.system + ' (' + entry.denomination + ')',
    'Year / Issue: ' + entry.year + ' — ' + entry.label,
    'Mintmark: ' + (entry.mintmark || 'None'),
    'Type: ' + entry.entryType,
    'Return JSON:',
    '{',
    '  "mintage": "Official mintage figure",',
    '  "composition": "Metal composition & weight e.g. 92.5% Silver • 11.31g",',
    '  "designer": "Obverse & reverse designers",',
    '  "midGradeAud": 0.0,',
    '  "uncGradeAud": 0.0,',
    '  "howToSpot": "Clear guide explaining design features, mintmark position, or how to spot the error",',
    '  "svgVisual": ""',
    '}',
    'All prices in AUD.'
  ].join('\n');

  return await callGemini({ prompt, images: [], jsonMode: true });
}

async function aiRefreshChecklistAndDiscoverNew(unownedEntries, existingKeys, onProgress) {
  const priceUpdates = [];
  for (let i = 0; i < unownedEntries.length; i += 30) {
    const chunk = unownedEntries.slice(i, i + 30);
    if (onProgress) {
      onProgress('Pricing unowned coins ' + (i + 1) + '–' + Math.min(i + 30, unownedEntries.length) + ' of ' + unownedEntries.length + '...');
    }
    const mappedChunk = chunk.map((e) => ({
      key: e.key,
      label: e.year + ' ' + e.denomination + ' ' + e.label + ' (' + (e.mintmark || 'No MM') + ')'
    }));
    const prompt = [
      'Return current typical purchase prices in AUD (for a nice circulated mid-grade example AND an uncirculated UNC example) for each unowned Australian coin below:',
      JSON.stringify(mappedChunk),
      'Return JSON array:',
      '[{ "key": "...", "priceAud": 0.0, "uncPriceAud": 0.0 }]'
    ].join('\n');

    const res = await callGemini({ prompt, images: [], jsonMode: true });
    if (Array.isArray(res)) priceUpdates.push(...res);
  }

  if (onProgress) onProgress('Checking for newly issued Australian circulating coins & errors...');
  const discoveryPrompt = [
    'Check for any newly issued Australian circulating coins (such as recent 2024-2026 King Charles III circulating commemoratives, coloured $2 coins, $1 commemoratives, or newly documented major Australian circulating errors) that might not yet be in a standard 1910-2026 checklist.',
    'Existing keys sample: ' + existingKeys.slice(-20).join(', ') + '.',
    'Return JSON array of any new entries (or empty array [] if none):',
    '[',
    '  {',
    '    "key": "AU_DEC_2D_2026_NEWISSUE",',
    '    "system": "Decimal",',
    '    "denomination": "$2",',
    '    "year": "2026",',
    '    "mintmark": "None",',
    '    "label": "Full official coin title",',
    '    "shortLabel": "Short label",',
    '    "entryType": "commemorative | error | standard",',
    '    "isDistinctDesign": true,',
    '    "defaultPriceAud": 5.0',
    '  }',
    ']'
  ].join('\n');

  let newEntries = [];
  try {
    const disc = await callGemini({ prompt: discoveryPrompt, images: [], jsonMode: true });
    if (Array.isArray(disc)) {
      newEntries = disc.filter((d) => d.key && !existingKeys.includes(d.key));
    }
  } catch (_) {}

  return { priceUpdates, newEntries };
}
