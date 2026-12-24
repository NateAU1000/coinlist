// ai.js — Google Gemini API Service for CoinList (Rate-Limit Safe & Strict AUD)

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-3-flash-preview', 'gemini-2.5-flash-lite'];

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

    for (let attempt = 0; attempt < 2; attempt++) {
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
      if (res.status === 429) {
        const isDailyQuota = /per_day|daily|quota exceeded/i.test(errText) && !/per_minute/i.test(errText);
        if (!isDailyQuota && attempt === 0) {
          await sleepMs(4500);
          continue;
        }
        const rateErr = new Error('RATE_LIMIT_429: Google AI free quota reached. Saved to To Be Processed queue.');
        rateErr.isRateLimit = true;
        throw rateErr;
      }

      if (res.status === 503 || res.status === 500 || res.status === 502) {
        lastError = new Error('Google AI servers temporarily busy (' + res.status + '). Trying backup model...');
        if (attempt === 0) {
          await sleepMs(2500);
          continue;
        }
        break;
      }

      lastError = new Error('Gemini API Error (' + res.status + '): ' + errText.slice(0, 140));
      if (res.status === 404) break;
      throw lastError;
    }
  }

  throw lastError;
}
async function aiIdentifyItem({ frontImage, backImage, extraImages = [], subjectType = 'coin', overrideHints = '' }) {
  const sideCount = [frontImage, backImage].filter(Boolean).length;
  const sideNote = sideCount === 1
    ? 'SINGLE-SIDE photo (infer full coin/note identity from the visible side, and set mintmarkVerified=false if the mintmark normally appears on the unphotographed side)'
    : 'photo(s)';

  const overrideBlock = overrideHints && overrideHints.trim()
    ? [
        'CRITICAL OWNER-PROVIDED OVERRIDE FACTS (TREAT AS 100% UNDISPUTED GROUND TRUTH — OVERRIDE ANYTHING YOU SEE IN THE PHOTO IF THEY CONFLICT):',
        overrideHints.trim(),
        'Update title, year, denomination, country, metal, purity %, fineWeightOz, grade, and notes to match these owner facts.'
      ].join('\n')
    : '';

  const prompt = [
    'You are an expert numismatist specializing in Australian and world coins, banknotes, RAM proof/mint sets, First Day Covers (PNCs), and gold trade coins (such as Austrian 1 Ducat & 4 Ducat coins).',
    'Analyze the provided ' + sideNote + '. Subject mode selected by user: ' + subjectType + '.',
    overrideBlock,
    'ORIENTATION RULES — Inspect each side carefully and calculate the EXACT clockwise rotation angle in degrees (-180 to 180) required to make the coin/note cleanly UPRIGHT:',
    '- Look at where the TOP of the main motif currently points like a clock face: if the top of the monarch head/crown, kangaroo ears, coat of arms, or horizontal denomination text points to 3 o clock, return -90 (counter-clockwise 90°); if it points to 9 o clock, return 90 (clockwise 90°); if upside down at 6 o clock, return 180; if tilted slightly (e.g. 1 o clock or 11 o clock), return the exact fine angle (-30 or +30).',
    '- Never return 0 unless the motif is already standing straight upright at 12 o clock.',
    '- Banknotes must be rotated horizontal, level, and right-way-up.',
    '- Sets/boxes/certificates are only fine-leveled so edges sit square without flipping vertical boxes sideways.',
    'CURRENCY RULES — ALL monetary figures MUST be in AUSTRALIAN DOLLARS (AUD), NOT USD:',
    '- Convert live gold and silver spot prices into AUD per troy ounce (using current USD/AUD ~ 1.52+ so 1 oz gold is ~$4,100–$4,600+ AUD and 0.1106 oz gold 1 Ducat melt is ~$480–$530+ AUD, never USD).',
    'Return JSON with this exact schema:',
    '{',
    '  "title": "Full descriptive name e.g. 1934-35 Australia Florin or 1915 Austrian 4 Ducat",',
    '  "category": "coin | banknote | set | pnc | trade_coin",',
    '  "isCommemorative": true,',
    '  "country": "Australia or country name",',
    '  "denomination": "e.g. 50c, $1, Penny, Florin, Sovereign, 4 Ducat",',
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
    '  "metal": "Always put base metal first followed by decimal purity where relevant e.g. Gold .986, Gold .917, Silver .925, Silver .800, Silver .500, Aluminium-Bronze, Cupro-Nickel, Bronze",',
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
    '}'
  ].join('\n');

  const images = [frontImage, backImage, ...extraImages.slice(0, 4)].filter(Boolean);
  return await callGemini({ prompt, images, jsonMode: true });
}
async function aiRegradeAndRepriceItem(item, { regradeAllowed = true } = {}) {
  const images = regradeAllowed
    ? [item.frontImage, item.backImage, ...(item.extraImages || [])].filter(Boolean)
    : [];
  const confirmedErrText = (item.confirmedErrors || [])
    .map((e) => e.name + (e.description ? ' (' + e.description + ')' : ''))
    .join('; ') || 'None';

  const hasSpecial = Boolean((item.specialDetails || '').trim());

  const prompt = [
    regradeAllowed
      ? 'Re-identify, re-grade AND re-price this numismatic item using the photos AND the owner-confirmed facts below.'
      : 'PRICE-ONLY UPDATE: Do NOT change the coin identity or grade ("' + (item.grade || 'VF 20') + '"). Only recalculate live AUD gold/silver spot melt and current AUD numismatic market value.',
    'TREAT ALL OWNER-CONFIRMED FACTS AS UNDISPUTED GROUND TRUTH (THEY OVERRIDE ANY PREVIOUS AI GUESS):',
    '- Current Title / Country / Year / Denomination: ' + item.title + ' | ' + item.country + ' | ' + item.year + ' | ' + item.denomination,
    '- Confirmed Mintmark: ' + (item.mintmarkVerified ? item.mintmark : (item.mintmark || 'Unverified')),
    '- Confirmed Errors/Varieties: ' + confirmedErrText,
    '- Owner Special Details (HIGHEST PRIORITY OVERRIDE — if this specifies denomination like 4 Ducat, metal like solid gold, year, error, or grade, rewrite title, year, denomination, metal, fineWeightOz, and grade to match it; if empty, determine fresh from photos): ' + (hasSpecial ? item.specialDetails.trim() : 'None (re-determine accurately from photos)'),
    '- Current Metal & Fine Weight: ' + (item.metal || 'Unknown') + ', ' + (item.fineWeightOz || 0) + ' troy oz',
    'If Special Details indicate forgery/counterfeit, classify grade as Counterfeit and set bullionAud to 0 unless precious metal is explicitly confirmed.',
    'ALL DOLLAR VALUES MUST BE IN AUSTRALIAN DOLLARS (AUD), NEVER USD.',
    'Return JSON:',
    '{',
    '  "title": "Updated full title reflecting any Special Details overrides",',
    '  "country": "' + (item.country || 'Australia') + '",',
    '  "denomination": "Updated denomination",',
    '  "year": "Updated year",',
    '  "metal": "Base metal first followed by decimal purity where relevant e.g. Gold .986, Silver .925, Silver .500, Bronze",',
    '  "fineWeightOz": 0.0,',
    '  "grade": "' + (regradeAllowed ? 'Updated grade e.g. AU 58 or MS 63' : (item.grade || 'VF 20')) + '",',
    '  "mintage": "' + (item.mintage || 'Official mintage') + '",',
    '  "rarity": "Common | Scarce | Rare | Key Date",',
    '  "goldBullionAud": 0.0,',
    '  "silverBullionAud": 0.0,',
    '  "bullionAud": 0.0,',
    '  "valueAud": 0.0,',
    '  "notes": "Updated concise description & valuation note in AUD"',
    '}'
  ].join('\n');

  return await callGemini({ prompt, images, jsonMode: true });
}

async function aiBulkRevalueCollection(items, onProgress) {
  const activeItems = items.filter((i) => !i.isSold && !i.isUnprocessed);
  if (!activeItems.length) return [];

  const updates = [];
  for (let i = 0; i < activeItems.length; i += 40) {
    if (i > 0) await sleepMs(2000);
    const chunk = activeItems.slice(i, i + 40);
    if (onProgress) {
      onProgress('Re-pricing ' + (i + 1) + '–' + Math.min(i + 40, activeItems.length) + ' of ' + activeItems.length + ' in AUD...');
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
      'Using live gold and silver spot prices in AUSTRALIAN DOLLARS (AUD, NOT USD) and current Australian numismatic market prices in AUD, recalculate goldBullionAud, silverBullionAud, bullionAud, and valueAud for each item below. Respect confirmedMintmark, confirmedErrors, and specialDetails as hard facts:',
      JSON.stringify(summaryList),
      'Return JSON array:',
      '[{ "uuid": "...", "goldBullionAud": 0.0, "silverBullionAud": 0.0, "bullionAud": 0.0, "valueAud": 0.0 }]'
    ].join('\n');

    const res = await callGemini({ prompt, images: [], jsonMode: true });
    if (Array.isArray(res)) updates.push(...res);
  }
  return updates;
}
async function aiNoodleCheck({ snapshotImage, denomination, ownedItems, catalogEntries }) {
  const prompt = [
    'You are helping an Australian coin collector noodle through circulated ' + denomination + ' coins.',
    'From this single photo, identify the exact year, design/commemorative name, mintmark (if visible), any obvious error/variety, and estimated grade. Value must be in AUD.',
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
    (it) => !it.isSold && !it.isUnprocessed && (it.denomination || '').toLowerCase() === denomination.toLowerCase() && String(it.year) === String(detected.year)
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
    'Provide accurate numismatic reference details in AUSTRALIAN DOLLARS (AUD) for this Australian circulated coin:',
    'System: ' + entry.system + ' (' + entry.denomination + ') | Year: ' + entry.year + ' — ' + entry.label + ' | Mintmark: ' + (entry.mintmark || 'None'),
    'Return JSON:',
    '{ "mintage": "Official mintage figure", "composition": "Metal composition & weight", "designer": "Obverse & reverse designers", "midGradeAud": 0.0, "uncGradeAud": 0.0, "howToSpot": "Identification & error spot guide", "svgVisual": "" }'
  ].join('\n');
  return await callGemini({ prompt, images: [], jsonMode: true });
}

async function aiRefreshChecklistAndDiscoverNew(unownedEntries, existingKeys, onProgress) {
  const priceUpdates = [];
  for (let i = 0; i < unownedEntries.length; i += 100) {
    if (i > 0) await sleepMs(2000);
    const chunk = unownedEntries.slice(i, i + 100);
    if (onProgress) {
      onProgress('Pricing AU List ' + (i + 1) + '–' + Math.min(i + 100, unownedEntries.length) + ' of ' + unownedEntries.length + ' in AUD...');
    }
    const mappedChunk = chunk.map((e) => ({
      key: e.key,
      label: e.year + ' ' + e.denomination + ' ' + e.label + ' (' + (e.mintmark || 'No MM') + ')'
    }));
    const prompt = [
      'Return current typical purchase prices in AUSTRALIAN DOLLARS (AUD, NOT USD) for a circulated mid-grade example AND an uncirculated UNC example for each Australian coin below:',
      JSON.stringify(mappedChunk),
      'Return JSON array: [{ "key": "...", "priceAud": 0.0, "uncPriceAud": 0.0 }]'
    ].join('\n');

    const res = await callGemini({ prompt, images: [], jsonMode: true });
    if (Array.isArray(res)) priceUpdates.push(...res);
  }

  if (onProgress) onProgress('Checking for newly issued Australian circulating coins & errors...');
  await sleepMs(1500);
  const discoveryPrompt = [
    'Check for any newly issued Australian circulating coins (2024–2026 King Charles III commemoratives, coloured $2, $1, or major circulating errors) not in existing keys sample: ' + existingKeys.slice(-20).join(', ') + '.',
    'Return JSON array (or [] if none): [{ "key": "AU_DEC_2D_2026_NEW", "system": "Decimal", "denomination": "$2", "year": "2026", "mintmark": "None", "label": "Full title", "shortLabel": "Short title", "entryType": "commemorative | error | standard", "isDistinctDesign": true, "defaultPriceAud": 5.0 }]'
  ].join('\n');

  let newEntries = [];
  try {
    const disc = await callGemini({ prompt: discoveryPrompt, images: [], jsonMode: true });
    if (Array.isArray(disc)) newEntries = disc.filter((d) => d.key && !existingKeys.includes(d.key));
  } catch (_) {}

  return { priceUpdates, newEntries };
}

async function aiPreloadFullAuList(allEntries, onProgress) {
  const results = [];
  for (let i = 0; i < allEntries.length; i += 85) {
    if (i > 0) await sleepMs(2500);
    const chunk = allEntries.slice(i, i + 85);
    if (onProgress) {
      onProgress('Pre-loading AU List specs ' + (i + 1) + '–' + Math.min(i + 85, allEntries.length) + ' of ' + allEntries.length + '...');
    }
    const compact = chunk.map((e) => ({
      key: e.key,
      title: e.year + ' ' + e.denomination + ' ' + e.label + (e.mintmark && e.mintmark !== 'None' ? ' (' + e.mintmark + ')' : ''),
      special: Boolean(e.isDistinctDesign || e.entryType !== 'standard')
    }));
    const prompt = [
      'Populate complete numismatic reference data in AUSTRALIAN DOLLARS (AUD) for every Australian coin below.',
      'For any coin where "special" is true (commemorative, error, or key mintmark), also provide a concise "howToSpot" identification guide and a direct Wikimedia Commons or public coin image URL in "photoUrl" if well known (otherwise leave "photoUrl" as empty string "").',
      JSON.stringify(compact),
      'Return JSON array: [{ "key": "...", "mintage": "...", "composition": "...", "designer": "...", "priceAud": 0.0, "uncPriceAud": 0.0, "howToSpot": "...", "photoUrl": "" }]'
    ].join('\n');

    const res = await callGemini({ prompt, images: [], jsonMode: true });
    if (Array.isArray(res)) results.push(...res);
  }
  return results;
}
