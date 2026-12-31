const GEMINI_MODELS = Array.of('gemini-3-flash-preview', 'gemini-flash-latest', 'gemini-flash-lite-latest');

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

window._activeApiCalls = 0;

function beginApiCall() {
  window._activeApiCalls = (Number(window._activeApiCalls) || 0) + 1;
  document.querySelectorAll('#processing-pill, .processing-pill-clone').forEach((el) => el.classList.remove('hidden'));
}

function endApiCall() {
  window._activeApiCalls = Math.max(0, (Number(window._activeApiCalls) || 0) - 1);
  if (window._activeApiCalls === 0) {
    document.querySelectorAll('#processing-pill, .processing-pill-clone').forEach((el) => el.classList.add('hidden'));
  }
}

function getPacificCycleInfo() {
  const now = new Date();
  const ptNow = new Date(now.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  const shifted = new Date(ptNow.getTime() - 60000);
  const y = shifted.getFullYear();
  const m = String(shifted.getMonth() + 1).padStart(2, '0');
  const d = String(shifted.getDate()).padStart(2, '0');
  const cycleKey = y + '-' + m + '-' + d;

  const nextPt = new Date(ptNow.getTime());
  nextPt.setHours(0, 1, 0, 0);
  if (ptNow >= nextPt) nextPt.setDate(nextPt.getDate() + 1);
  const nextResetIso = new Date(now.getTime() + (nextPt.getTime() - ptNow.getTime())).toISOString();
  const calMonthKey = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  return { cycleKey, nextResetIso, calMonthKey };
}

async function recordTokenUsage(tier, usageMeta) {
  if (!usageMeta) return;
  const inTok = Number(usageMeta.promptTokenCount) || 0;
  const outTok = (Number(usageMeta.candidatesTokenCount) || 0) + (Number(usageMeta.thoughtsTokenCount) || 0);
  const totTok = Number(usageMeta.totalTokenCount) || (inTok + outTok);
  if (!totTok) return;

  const { cycleKey, calMonthKey } = getPacificCycleInfo();
  const def = { dayKey: cycleKey, monthKey: calMonthKey, freeDay: 0, freeMonth: 0, freeAll: 0, paidDay: 0, paidMonth: 0, paidAll: 0, paidCostAud: 0 };
  const stats = await getSetting('tokenTelemetry', def);

  if (stats.dayKey !== cycleKey) { stats.dayKey = cycleKey; stats.freeDay = 0; stats.paidDay = 0; }
  if (stats.monthKey !== calMonthKey) { stats.monthKey = calMonthKey; stats.freeMonth = 0; stats.paidMonth = 0; }

  if (tier === 'paid') {
    stats.paidDay += totTok;
    stats.paidMonth += totTok;
    stats.paidAll += totTok;
    const usdCost = (inTok / 1000000) * 0.30 + (outTok / 1000000) * 2.50;
    const rate = Number(window.LIVE_USD_TO_AUD) || 1.54;
    stats.paidCostAud = Number(((stats.paidCostAud || 0) + usdCost * rate).toFixed(4));
  } else {
    stats.freeDay += totTok;
    stats.freeMonth += totTok;
    stats.freeAll += totTok;
  }
  await setSetting('tokenTelemetry', stats);
}

async function getActiveApiRoutingState() {
  let freeKey = await getSetting('geminiFreeApiKey', '');
  const paidKey = await getSetting('geminiPaidApiKey', '');
  const legacyKey = await getSetting('geminiApiKey', '');
  if (!freeKey && !paidKey && legacyKey) {
    freeKey = legacyKey;
    await setSetting('geminiFreeApiKey', legacyKey);
  }
  const overrideMode = await getSetting('debugApiOverride', 'auto');
  const fallbackUntil = await getSetting('paidFallbackActiveUntil', '');
  const stickyPaidActive = Boolean(fallbackUntil && new Date().toISOString() < fallbackUntil);
  if (fallbackUntil && !stickyPaidActive) await setSetting('paidFallbackActiveUntil', '');
  const isPaidDefault = overrideMode === 'paid' ? Boolean(paidKey) : overrideMode === 'free' ? false : Boolean(paidKey && (!freeKey || stickyPaidActive));
  return { freeKey, paidKey, stickyPaidActive, isPaidDefault, overrideMode };
}
function parseGroundedJson(rawText) {
  const cleaned = String(rawText || '').replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(cleaned); } catch (_) {}
  const firstArr = cleaned.indexOf('[');
  const lastArr = cleaned.lastIndexOf(']');
  const firstObj = cleaned.indexOf('{');
  const lastObj = cleaned.lastIndexOf('}');
  if (firstArr !== -1 && lastArr > firstArr && (firstObj === -1 || firstArr < firstObj)) {
    return JSON.parse(cleaned.slice(firstArr, lastArr + 1));
  }
  if (firstObj !== -1 && lastObj > firstObj) {
    return JSON.parse(cleaned.slice(firstObj, lastObj + 1));
  }
  throw new Error('Could not parse JSON from AI response: ' + cleaned.slice(0, 120));
}

function sanitizeUngroundedOutput(parsed) {
  if (!parsed) return parsed;
  if (Array.isArray(parsed)) {
    return parsed.map((row) => (row && typeof row === 'object' ? { ...row, detailPhotos: new Array() } : row));
  }
  if (typeof parsed === 'object' && Array.isArray(parsed.detailPhotos)) {
    return { ...parsed, detailPhotos: new Array() };
  }
  return parsed;
}

async function executeGeminiWithKey(apiKey, tier, parts, { jsonMode = true, useGoogleSearch = false, lightThinking = false } = {}) {
  const host = Array.of('generativelanguage', 'googleapis', 'com').join('.');
  let lastError = null;
  const hasImages = parts.length > 1;
  const timeoutMs = hasImages ? 90000 : 35000;

  for (let i = 0; i < GEMINI_MODELS.length; i++) {
    const model = GEMINI_MODELS.at(i);
    const endpoint = 'https://' + host + '/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(apiKey);
    for (let attempt = 0; attempt < 2; attempt++) {
      const t0 = Date.now();
      if (typeof logDebug === 'function') {
        await logDebug('AI_REQ', tier.toUpperCase() + ' -> ' + model + ' (try ' + (attempt + 1) + ', search=' + useGoogleSearch + ')');
      }
      const genCfg = { temperature: 0.1 };
      if (jsonMode && !useGoogleSearch) genCfg.responseMimeType = 'application/json';
      if (model.startsWith('gemini-3')) genCfg.thinkingConfig = { thinkingLevel: lightThinking ? 'minimal' : 'low' };
      else if (!model.includes('lite')) genCfg.thinkingConfig = { thinkingBudget: lightThinking ? 0 : 512 };

      const payload = { contents: Array.of({ parts }), generationConfig: genCfg };
      if (useGoogleSearch) payload.tools = Array.of({ googleSearch: {} });

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      let res;
      try {
        res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify(payload)
        });
      } catch (netErr) {
        clearTimeout(timer);
        const isTimeout = netErr && netErr.name === 'AbortError';
        lastError = new Error(isTimeout ? 'AI request timed out after ' + (timeoutMs / 1000) + 's.' : (netErr.message || 'Network error'));
        if (typeof logDebug === 'function') await logDebug('AI_ERR', model + (isTimeout ? ' TIMEOUT' : ' NET_ERR'), lastError.message);
        if (attempt === 0 && !isTimeout) { await sleepMs(1500); continue; }
        break;
      }
      clearTimeout(timer);
      const elapsed = Date.now() - t0;
      if (res.ok) {
        const json = await res.json();
        await recordTokenUsage(tier, json.usageMetadata);
        const text = (json.candidates && json.candidates.at(0) && json.candidates.at(0).content && json.candidates.at(0).content.parts && json.candidates.at(0).content.parts.map((p) => p.text || '').join('')) || '';
        if (typeof logDebug === 'function') {
          await logDebug('AI_OK', model + ' HTTP 200 in ' + elapsed + 'ms (grounded=' + useGoogleSearch + ')', { tokens: json.usageMetadata || {}, response: text });
        }
        if (!jsonMode) return text;
        const parsed = parseGroundedJson(text);
        return useGoogleSearch ? parsed : sanitizeUngroundedOutput(parsed);
      }
      const errText = await res.text();
      if (typeof logDebug === 'function') await logDebug('AI_ERR', model + ' HTTP ' + res.status + ' in ' + elapsed + 'ms', errText);
      if (res.status === 429) {
        const isDailyQuota = useGoogleSearch || (/per_day|daily|quota exceeded|limit:\s*0/i.test(errText) && !/per_minute/i.test(errText));
        if (!isDailyQuota && attempt === 0) {
          if (typeof logDebug === 'function') await logDebug('AI_WAIT', '429 RPM limit — sleeping 4500ms before retry');
          await sleepMs(4500);
          continue;
        }
        const rateErr = new Error('RATE_LIMIT_429: Google AI quota reached.');
        rateErr.isRateLimit = true;
        lastError = rateErr;
        if (tier === 'free' && useGoogleSearch) return Promise.reject(rateErr);
        break;
      }
      if (res.status === 503 || res.status === 500 || res.status === 502) {
        lastError = new Error('Google AI servers temporarily busy (' + res.status + ').');
        break;
      }
      lastError = new Error('Gemini API Error (' + res.status + '): ' + errText.slice(0, 140));
      if (res.status === 404 || res.status === 400) break;
      throw lastError;
    }
  }
  throw lastError;
}
async function callGemini({ prompt, images = new Array(), jsonMode = true, forcePaid = false, ignoreDebugOverride = false, useGoogleSearch = false, requireGoogleSearch = false, lightThinking = false, taskLabel = '' }) {
  beginApiCall();
  try {
    const { freeKey, paidKey, isPaidDefault, overrideMode } = await getActiveApiRoutingState();
    if (!freeKey && !paidKey) {
      throw new Error('Missing Google AI API key. Tap the Settings gear (top right) to add your key.');
    }
    const buildParts = (extraRule = '') => {
      const pList = Array.of({ text: extraRule ? prompt + '\n' + extraRule : prompt });
      for (const dataUrl of images) {
        if (!dataUrl) continue;
        const splitIdx = dataUrl.indexOf(',');
        const meta = dataUrl.slice(0, splitIdx);
        const b64 = dataUrl.slice(splitIdx + 1);
        const mimeMatch = meta.match(/:(.*?);/);
        pList.push({ inline_data: { mime_type: mimeMatch ? mimeMatch.at(1) : 'image/jpeg', data: b64 } });
      }
      return pList;
    };

    const parts = buildParts();
    const effectiveOverride = ignoreDebugOverride ? 'auto' : overrideMode;
    if (typeof logDebug === 'function') {
      await logDebug('AI_ROUTE', (taskLabel ? taskLabel + ' | ' : '') + 'Images=' + (parts.length - 1) + ' | override=' + effectiveOverride + ' | search=' + useGoogleSearch);
    }
    const opts = { jsonMode, useGoogleSearch, lightThinking };

    const runFreeWithSearchFallback = async () => {
      try {
        return await executeGeminiWithKey(freeKey, 'free', parts, opts);
      } catch (freeErr) {
        if (freeErr.isRateLimit && useGoogleSearch) {
          if (requireGoogleSearch) {
            throw new Error('Live RAM web search requires Search Grounding quota (switch to Paid Key or try later).');
          }
          if (typeof logDebug === 'function') await logDebug('AI_FALLBACK', 'Free Search Grounding 429 — retrying ungrounded with anti-fabrication abstain rules');
          const abstainRule = 'ANTI-FABRICATION RULE: Live web search is offline. Return "" (empty string) for "mintage" and "designer" unless 100% certain from canonical pre-2024 Australian Mint records, and ALWAYS return "detailPhotos": [] (empty array). NEVER guess or fabricate numbers, names, or URLs.';
          return await executeGeminiWithKey(freeKey, 'free', buildParts(abstainRule), { jsonMode, useGoogleSearch: false, lightThinking });
        }
        throw freeErr;
      }
    };

    if (effectiveOverride === 'free') {
      if (!freeKey) throw new Error('Free Key Override is selected, but no Free API key is entered.');
      return await runFreeWithSearchFallback();
    }
    if (effectiveOverride === 'paid') {
      if (!paidKey) throw new Error('Paid Key Override is selected, but no Paid API key is entered.');
      return await executeGeminiWithKey(paidKey, 'paid', parts, opts);
    }
    if (paidKey && (forcePaid || isPaidDefault)) {
      return await executeGeminiWithKey(paidKey, 'paid', parts, opts);
    }
    try {
      return await runFreeWithSearchFallback();
    } catch (err) {
      if (err.isRateLimit && paidKey) {
        const { nextResetIso } = getPacificCycleInfo();
        await setSetting('paidFallbackActiveUntil', nextResetIso);
        if (typeof logDebug === 'function') await logDebug('AI_FALLBACK', 'Free 429 tripped — sticky-switched to Paid until ' + nextResetIso);
        if (typeof updateHeaderStatus === 'function') updateHeaderStatus();
        return await executeGeminiWithKey(paidKey, 'paid', parts, opts);
      }
      throw err;
    }
  } finally {
    endApiCall();
  }
}



async function aiIdentifyItem({ frontImage, backImage, extraImages = [], subjectType = 'coin', overrideHints = '', forcePaid = false }) {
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
    'STRIKE, PACKAGING & BANKNOTE FACE VALUE RULES:',
    '- Use category "set" ONLY when 2 or more coins are housed together in the same case, folder, album, or card (e.g. RAM Mint Set or Proof Set).',
    '- Use category "carded" when a SINGLE coin is sealed in commercial mint or dealer packaging (blister card, presentation box, capsule with COA, or pouch).',
    '- Set "isProof": true whenever the coin or set is a Proof strike (mirror fields, frosted relief, PR/PF grade, or labeled Proof).',
    '- For banknotes: set "faceValueAud" to the AUD face value of any Australian decimal banknote ($1 to $100) or the live AUD exchange-rate value of any current redeemable international banknote (0 if obsolete/demonetized or not a banknote).',
        'STANDARDIZED TITLE & COUNTRY NAMING RULES (MANDATORY):',
    '- Format "title" strictly as: [Year] [Country] [Denomination] [Commemorative / Design / Variety].',
    '- Country naming: Always use "US" for United States coins/notes (e.g. "1921 US Morgan Dollar"), and "UK" for ALL British coins/notes across all eras (e.g. "1935 UK Crown Silver Jubilee", "2016 UK £2 Shakespeare") UNLESS it is a distinct regional/territorial variety such as a Scottish £1 ("1984 UK £1 Scottish Thistle") or Crown Dependency ("Jersey", "Guernsey", "Isle of Man"). For all other countries use the concise English country noun ("Australia", "Austria", "Canada", "New Zealand"), never demonyms like "Australian" or "Austrian".',
    '- Omit the word "Coin" from titles (write "2024 Australia $1", NOT "2024 Australia $1 Coin").',
    '- Omit monarch names on standard circulating issues unless the release specifically commemorates a Royal Visit, Coronation, Jubilee, or Royal Wedding.',
    'CURRENCY & LIVE SPOT FLOOR RULES — ALL monetary figures MUST be in US DOLLARS (USD), NOT AUD:',
    '- Live spot prices (USD/oz): Gold = US$' + (Number(window.LIVE_GOLD_SPOT_USD) || 0).toFixed(2) + '/oz, Silver = US$' + (Number(window.LIVE_SILVER_SPOT_USD) || 0).toFixed(2) + '/oz.',
    '- Calculate "bullionAud" in USD using fineWeightOz multiplied by the live USD spot price above, and ensure "valueAud" (total value in USD) is NEVER less than "bullionAud". The app converts USD to AUD automatically.',
    'Return JSON with this exact schema:',
    '{',
    '  "title": "Standardized title e.g. 2024 Australia $1, 1921 US Morgan Dollar, 2016 UK £2 Shakespeare, or 1915 Austria 4 Ducat",',
    '  "category": "coin | banknote | set | carded | pnc | trade_coin",',
    '  "isCommemorative": true,',
    '  "isProof": false,',
    '  "serialNumber": "Banknote serial number & prefix if banknote, else empty string",',
    '  "signatures": "Banknote signatory names if banknote e.g. Coombs / Wilson, else empty string",',
    '  "faceValueAud": 0.0,',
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
    '  "checklistKey": "If Australian circulated/UNC/Proof catalog item, exact key e.g. AU_DEC_50C_1966_ROUND else empty string",',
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
  return await callGemini({ prompt, images, jsonMode: true, forcePaid });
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
      : 'PRICE-ONLY UPDATE: Do NOT change the coin identity or grade ("' + (item.grade || 'VF 20') + '"). Only recalculate live AUD gold/silver spot melt, banknote face value, and current AUD numismatic market value.',
    'TREAT ALL OWNER-CONFIRMED FACTS AS UNDISPUTED GROUND TRUTH (THEY OVERRIDE ANY PREVIOUS AI GUESS):',
    '- Current Title / Country / Year / Denomination: ' + item.title + ' | ' + item.country + ' | ' + item.year + ' | ' + item.denomination,
    '- Confirmed Mintmark: ' + (item.mintmarkVerified ? item.mintmark : (item.mintmark || 'Unverified')),
    '- Confirmed Errors/Varieties: ' + confirmedErrText,
    '- Owner AI Notes (UNDISPUTED LATEST MANUAL CORRECTIONS — MUST BE RESPECTED AS 100% FACT): ' + ((item.aiNotes || '').trim() || 'None'),
    '- Owner Special Details (HIGHEST PRIORITY OVERRIDE — if this specifies denomination like 4 Ducat, metal like solid gold, year, error, or grade, rewrite title, year, denomination, metal, fineWeightOz, and grade to match it; if empty, determine fresh from photos): ' + (hasSpecial ? item.specialDetails.trim() : 'None (re-determine accurately from photos)'),
    '- Current Metal & Fine Weight: ' + (item.metal || 'Unknown') + ', ' + (item.fineWeightOz || 0) + ' troy oz',
    '- Standard Title Rule: Format title as [Year] [Country] [Denomination] [Theme/Variety], using "US" for United States and "UK" for British coins (except distinct regional/Scottish varieties), and never appending "Coin".',
    '- Live Spot Prices (USD/oz): Gold = US$' + (Number(window.LIVE_GOLD_SPOT_USD) || 0).toFixed(2) + '/oz, Silver = US$' + (Number(window.LIVE_SILVER_SPOT_USD) || 0).toFixed(2) + '/oz.',
    'For banknotes, calculate "faceValueAud" in USD (Australian decimal $1–$100 notes converted to USD, or current international notes converted to USD; 0 otherwise).',
    'If Special Details indicate forgery/counterfeit, classify grade as Counterfeit and set bullionAud to 0 unless precious metal is explicitly confirmed.',
    'ALL DOLLAR VALUES MUST BE IN US DOLLARS (USD) — set bullionAud = fineWeightOz * liveSpotUsdPerOz, and valueAud >= bullionAud. The app multiplies by the live USD-to-AUD exchange rate automatically.',
    'Return JSON:',
    '{',
    '  "title": "Updated full title reflecting any Special Details overrides",',
    '  "category": "' + (item.category || 'coin') + '",',
    '  "isProof": ' + Boolean(item.isProof) + ',',
    '  "faceValueAud": ' + (Number(item.faceValueAud) || 0) + ',',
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
  const forcePaid = activeItems.length > 800;

  const updates = [];
  for (let i = 0; i < activeItems.length; i += 40) {
    if (i > 0) await sleepMs(2000);
    const chunk = activeItems.slice(i, i + 40);
    if (onProgress) {
      onProgress('Re-pricing ' + (i + 1) + '–' + Math.min(i + 40, activeItems.length) + ' of ' + activeItems.length + ' in AUD...');
    }

    const summaryList = chunk.map((it) => ({
      uuid: it.uuid,
      category: it.category,
      title: it.title,
      year: it.year,
      denomination: it.denomination,
      confirmedMintmark: it.mintmarkVerified ? it.mintmark : (it.mintmark || 'Unverified'),
      grade: it.grade,
      metal: it.metal,
      fineWeightOz: it.fineWeightOz || 0,
      confirmedErrors: (it.confirmedErrors || new Array()).map((e) => e.name),
      aiNotes: it.aiNotes || '',
      specialDetails: it.specialDetails || ''
    }));

    const goldSpotStr = (Number(window.LIVE_GOLD_SPOT_USD) || 0).toFixed(2);
    const silverSpotStr = (Number(window.LIVE_SILVER_SPOT_USD) || 0).toFixed(2);
    const prompt = Array.of(
      'Using exact live spot prices Gold = US$' + goldSpotStr + '/oz and Silver = US$' + silverSpotStr + '/oz in US DOLLARS (USD) and current numismatic market prices in USD, recalculate goldBullionAud, silverBullionAud, bullionAud (= fineWeightOz * spotUsdPerOz), faceValueAud (for redeemable banknotes in USD, else 0), and total valueAud (>= bullionAud) in USD for each item below. Respect confirmedMintmark, confirmedErrors, aiNotes, and specialDetails as hard facts:',
      JSON.stringify(summaryList),
      'Return JSON array (all values in USD):',
      '[{ "uuid": "...", "goldBullionAud": 0.0, "silverBullionAud": 0.0, "bullionAud": 0.0, "faceValueAud": 0.0, "valueAud": 0.0 }]'
    ).join('\n');

    const res = await callGemini({ prompt, images: [], jsonMode: true, forcePaid });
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

const AU_REF_HIERARCHY_LINES = Array.of(
  'REFERENCE SOURCE HIERARCHY FOR SPECS (Mintage, Composition, Designers):',
  '1. Primary: ramint.gov.au',
  '2. Secondary: onlinecoin.club',
  '3. Tertiary: numista.com',
  'COMPOSITION RULE: State ONE exact metal alloy & purity for this specific coin (e.g. "Silver .925", "Silver .999", "Gold .917", "Aluminium-Bronze", "Cupro-Nickel", "Bronze") — NEVER write two different purities like "Silver .925 / .999" and never include "(<$50 Face)".',
  'PHOTO SOURCE & ORDER RULES (CRITICAL — NEVER use Wikipedia/Wikimedia):',
  '- FOR MULTI-COIN SETS (denomination === "Set"): Search ramint.gov.au and Australian numismatic/dealer listings (do NOT restrict to numista.com). Index 0 MUST be a photo of the complete PACKAGED / CASED / FOLDER SET, followed by individual coin REVERSE (tails) photos showing the unique designs in the set (NEVER include standard monarch obverse/heads photos).',
  '- FOR PACKAGED / CARDED / BOXED UNC OR PROOF COINS (Uncirculated/Proof single coins, Carded, or Cased): Search ramint.gov.au, numista.com, and Australian numismatic listings. Index 0 MUST be a photo of the coin in its CARD, BLISTER PACK, BOX, or CAPSULE, followed by the coin REVERSE (tails) image (and Obverse if available).',
  '- FOR LOOSE / STANDARD SINGLE COINS: Search site:numista.com first (and site:ramint.gov.au second), returning strictly [reverseOrDesignUrl, obverseHeadsUrl] — REVERSE (tails) FIRST at index 0, OBVERSE (heads) SECOND at index 1.',
  '- NEVER return two identical views or two obverse/heads images. Return [] if no verified direct image URL (.jpg, .png, .webp) is found.'
);

async function aiFetchNeededCoinSpecs(entry) {
  const isSet = entry.denomination === 'Set';
  const isPackaged = isSet || entry.system === 'Uncirculated' || entry.system === 'Proof' || /carded|cased|set|box|folder/i.test(entry.label || '');
  const focusHint = isSet
    ? 'Find the PACKAGED / CASED SET photo first (index 0), plus individual coin REVERSE (tails) photos if available (no monarch heads).'
    : isPackaged
    ? 'Find the PACKAGED / CARDED / BOXED coin photo first (index 0), plus the coin REVERSE (tails) photo.'
    : 'Find BOTH Reverse (tails) first (index 0) and Obverse (heads) second (index 1).';
  const prompt = Array.of(
    'Use Google Search to find accurate numismatic reference details in US DOLLARS (USD) and reference photos for this Australian coin/set:',
    'System: ' + entry.system + ' (' + entry.denomination + ') | Year: ' + entry.year + ' — ' + entry.label + ' | Mintmark: ' + (entry.mintmark || 'None'),
    focusHint,
    ...AU_REF_HIERARCHY_LINES,
    'Return ONLY valid JSON (no markdown fences, all prices in USD):',
    '{ "mintage": "Official mintage figure", "composition": "Single exact metal composition & weight", "designer": "Obverse & reverse designers", "midGradeAud": 0.0, "uncGradeAud": 0.0, "howToSpot": "Identification & mintmark/error spot guide", "detailPhotos": [] }'
  ).join('\n');
  return await callGemini({
    prompt,
    images: new Array(),
    jsonMode: true,
    useGoogleSearch: true,
    lightThinking: false,
    taskLabel: 'AI Specs: ' + entry.label
  });
}

async function aiPreloadFullAuList(allEntries, onProgress, includeDiscovery = true, onChunkDone = null) {
  const results = new Array();
  const CHUNK_SIZE = 5;
  for (let i = 0; i < allEntries.length; i += CHUNK_SIZE) {
    if (i > 0) await sleepMs(1200);
    const chunk = allEntries.slice(i, i + CHUNK_SIZE);
    if (onProgress) {
      onProgress('Pre-loading AU List ' + (i + 1) + '–' + Math.min(i + CHUNK_SIZE, allEntries.length) + ' of ' + allEntries.length + '...');
    }
    const compact = chunk.map((e) => ({
      key: e.key,
      system: e.system,
      denomination: e.denomination,
      year: e.year,
      title: e.label + (e.mintmark && e.mintmark !== 'None' ? ' (' + e.mintmark + ')' : ''),
      needsCloseups: Boolean(e.isDistinctDesign || e.entryType !== 'standard' || (e.mintmark && e.mintmark !== 'None'))
    }));
    const prompt = Array.of(
      'Use Google Search to populate complete numismatic reference data in US DOLLARS (USD) and reference image URLs for every Australian coin/set below.',
      ...AU_REF_HIERARCHY_LINES,
      'For EVERY entry where "needsCloseups" is true, include a clear "howToSpot" guide and verified direct image URLs in "detailPhotos" following the exact order rules above (Packaged Set/Card/Box first for Sets & UNC/Proof; Reverse tails first for loose coins). For standard circulating coins where "needsCloseups" is false, return "detailPhotos": [].',
      JSON.stringify(compact),
      'Return ONLY valid JSON array (no markdown fences, prices in USD): [{ "key": "...", "mintage": "...", "composition": "...", "designer": "...", "priceAud": 0.0, "uncPriceAud": 0.0, "howToSpot": "...", "detailPhotos": [] }]'
    ).join('\n');

    const res = await callGemini({
      prompt,
      images: new Array(),
      jsonMode: true,
      forcePaid: true,
      useGoogleSearch: true,
      lightThinking: false,
      taskLabel: 'Preload Chunk ' + (Math.floor(i / CHUNK_SIZE) + 1)
    });
    if (Array.isArray(res)) {
      results.push(...res);
      if (typeof onChunkDone === 'function') await onChunkDone(res);
    }
  }

  if (!includeDiscovery) return results;

  if (onProgress) onProgress('Discovering additional RAM & Perth Mint UNC & Proof releases...');
  await sleepMs(1500);
  const discoverPrompt = Array.of(
    'Use Google Search across ramint.gov.au, onlinecoin.club, and numista.com to list notable Royal Australian Mint (RAM) and Perth Mint non-circulating Uncirculated (UNC) and Proof single coins and multi-coin sets (1966–2026).',
    'STRICT INCLUSION & EXCLUSION RULES:',
    '- ONLY include Australian legal-tender issues where the face value of the coin (or EVERY coin in the set) is STRICTLY LESS THAN $50 (e.g., 5c, 10c, 20c, 50c, $1, $2, $5, $10, $20, $25, or Set).',
    '- EXCLUDE all gold bullion coins, Perth Mint silver bullion series (Kookaburras, Kangaroos, Koalas, Eagles, Emus, Swans), Chinese Lunar coins, and PNC stamp/coin covers.',
    '- Keep Proof coins/sets in system "Proof" and non-proof Uncirculated coins/sets in system "Uncirculated".',
    'Return ONLY valid JSON array of up to 60 major releases (prices in USD, single exact composition, packaged set/card photo first in detailPhotos, never Wikipedia URLs):',
    '[{ "key": "AU_UNC_OR_PRF_YYYY_SLUG", "system": "Uncirculated | Proof", "denomination": "Set | $25 | $20 | $10 | $5 | $2 | $1 | 50c | 20c", "year": "YYYY", "label": "Full Official Release Title", "mintage": "...", "composition": "...", "designer": "...", "priceAud": 0.0, "uncPriceAud": 0.0, "howToSpot": "...", "detailPhotos": [] }]'
  ).join('\n');
  const extra = await callGemini({
    prompt: discoverPrompt,
    images: new Array(),
    jsonMode: true,
    forcePaid: true,
    useGoogleSearch: true,
    lightThinking: true,
    taskLabel: 'Discover NCLT Releases'
  });
  if (Array.isArray(extra)) {
    const discovered = new Array();
    for (const item of extra) {
      if (item && item.key && item.label && (item.system === 'Uncirculated' || item.system === 'Proof')) {
        discovered.push({ ...item, isNewDiscovered: true });
      }
    }
    results.push(...discovered);
    if (typeof onChunkDone === 'function' && discovered.length) await onChunkDone(discovered);
  }

  return results;
}

async function aiLoadNewAuListFromRam(neededEntries, existingKeys, lastCheckedDate, onProgress) {
  const priceUpdates = [];
  for (let i = 0; i < neededEntries.length; i += 100) {
    if (i > 0) await sleepMs(2000);
    const chunk = neededEntries.slice(i, i + 100);
    if (onProgress) {
      onProgress('Updating Needed prices ' + (i + 1) + '–' + Math.min(i + 100, neededEntries.length) + ' of ' + neededEntries.length + ' in AUD...');
    }
    const mappedChunk = chunk.map((e) => ({
      key: e.key,
      system: e.system,
      label: e.year + ' ' + e.denomination + ' ' + e.label + ' (' + (e.mintmark || 'No MM') + ')'
    }));
    const prompt = [
      'Return current typical purchase prices in AUSTRALIAN DOLLARS (AUD, NOT USD) for a mid-grade example AND an uncirculated/proof example for each Australian coin/set below:',
      JSON.stringify(mappedChunk),
      'Return JSON array: [{ "key": "...", "priceAud": 0.0, "uncPriceAud": 0.0 }]'
    ].join('\n');
    const res = await callGemini({ prompt, images: [], jsonMode: true });
    if (Array.isArray(res)) priceUpdates.push(...res);
  }

  const sinceClause = lastCheckedDate
    ? 'released by the Royal Australian Mint (RAM) since ' + lastCheckedDate.slice(0, 10)
    : 'released by the Royal Australian Mint (RAM) from 2027 onward';
  if (onProgress) onProgress('Checking Royal Australian Mint website for new releases...');
  await sleepMs(1500);

  const discoveryPrompt = [
    'Check for new Australian legal-tender coins and sets ' + sinceClause + ' across Decimal circulating, Uncirculated (UNC), and Proof releases not in existing keys sample: ' + existingKeys.slice(-25).join(', ') + '.',
    'STRICT INCLUSION & EXCLUSION RULES (DO NOT VIOLATE):',
    '- ONLY include Australian legal-tender issues where the face value of the coin (or EVERY individual coin in the set) is STRICTLY LESS THAN $50 (e.g., 5c, 10c, 20c, 50c, $1, $2, $5, $10, $20, $25, or standard sets).',
    '- EXCLUDE all gold bullion coins.',
    '- EXCLUDE all multi-year Perth Mint silver bullion series (Silver Kookaburras, Silver Kangaroos, Silver Koalas, Wedge-Tailed Eagles, Emus, Swans).',
    '- EXCLUDE all Chinese Lunar / "Year of the..." coins.',
    '- EXCLUDE all joint Australia Post / RAM First Day Cover stamp & coin sets (PNCs).',
    'Return JSON array (or [] if none):',
    '[{ "key": "AU_SYS_2027_SLUG", "system": "Decimal | Uncirculated | Proof", "denomination": "50c | $1 | $2 | $5 | $10 | $20 | $25 | Set", "year": "2027", "mintmark": "Canberra", "label": "Full RAM Release Title", "shortLabel": "Short Title", "entryType": "commemorative | error | uncirculated | proof | standard", "isDistinctDesign": true, "defaultPriceAud": 25.0, "mintage": "", "composition": "", "howToSpot": "" }]'
  ].join('\n');

  let newEntries = [];
  try {
    const disc = await callGemini({ prompt: discoveryPrompt, images: [], jsonMode: true });
    if (Array.isArray(disc)) newEntries = disc.filter((d) => d.key && !existingKeys.includes(d.key));
  } catch (_) {}

  return { priceUpdates, newEntries };
}

async function aiEnrichCustomAuEntries(customEntries, onProgress) {
  if (!customEntries.length) return [];
  if (onProgress) onProgress('Fetching AI specs & prices for ' + customEntries.length + ' custom coin(s)...');
  const compact = customEntries.map((e) => ({
    key: e.key,
    system: e.system,
    denomination: e.denomination,
    year: e.year,
    label: e.label
  }));
  const prompt = [
    'Populate complete numismatic reference data in AUSTRALIAN DOLLARS (AUD) for each user-added Australian coin/set below. Also provide a concise "howToSpot" identification guide and up to 2 direct Wikimedia Commons or public coin image URLs in "detailPhotos" if well known (else []):',
    JSON.stringify(compact),
    'Return JSON array: [{ "key": "...", "mintage": "...", "composition": "...", "designer": "...", "priceAud": 0.0, "uncPriceAud": 0.0, "howToSpot": "...", "detailPhotos": [] }]'
  ].join('\n');
  const res = await callGemini({ prompt, images: [], jsonMode: true });
  return Array.isArray(res) ? res : [];
}

async function aiFetchLiveSpotAndFxUsd({ totalGoldOz = 0, totalSilverOz = 0 } = {}) {
  beginApiCall();
  try {
    const t0 = Date.now();
    let goldSpot = 0;
    let silverSpot = 0;
    let fx = 0;

    try {
      const [fxRes, auRes, agRes] = await Promise.all([
        fetch('https://' + Array.of('open', 'er-api', 'com').join('.') + '/v6/latest/USD'),
        fetch('https://' + Array.of('api', 'gold-api', 'com').join('.') + '/price/XAU'),
        fetch('https://' + Array.of('api', 'gold-api', 'com').join('.') + '/price/XAG')
      ]);
      if (fxRes.ok) {
        const fxJson = await fxRes.json();
        fx = Number(fxJson && fxJson.rates && fxJson.rates.AUD) || 0;
      }
      if (auRes.ok) {
        const auJson = await auRes.json();
        goldSpot = Number(auJson && auJson.price) || 0;
      }
      if (agRes.ok) {
        const agJson = await agRes.json();
        silverSpot = Number(agJson && agJson.price) || 0;
      }
    } catch (err) {
      if (typeof logDebug === 'function') await logDebug('FX_ERR', 'Primary feed error: ' + (err && err.message));
    }

    if (!fx) {
      try {
        const backupFx = await fetch('https://' + Array.of('api', 'frankfurter', 'app').join('.') + '/latest?from=USD&to=AUD');
        if (backupFx.ok) {
          const bJson = await backupFx.json();
          fx = Number(bJson && bJson.rates && bJson.rates.AUD) || 0;
        }
      } catch (_) {}
    }

    if (!fx) fx = Number(window.LIVE_USD_TO_AUD) || 1.54;
    if (!goldSpot) goldSpot = Number(window.LIVE_GOLD_SPOT_USD) || 0;
    if (!silverSpot) silverSpot = Number(window.LIVE_SILVER_SPOT_USD) || 0;

    const elapsed = Date.now() - t0;
    if (typeof logDebug === 'function') {
      await logDebug('FX_SPOT', 'Live Feed in ' + elapsed + 'ms | Gold US$' + goldSpot.toFixed(2) + '/oz | Silver US$' + silverSpot.toFixed(2) + '/oz | USD->AUD ' + fx.toFixed(4));
    }
    return { goldSpotUsdPerOz: goldSpot, silverSpotUsdPerOz: silverSpot, usdToAudRate: fx };
  } finally {
    endApiCall();
  }
}

async function aiCheckRamReleasesPreview(sinceIsoDate) {
  const sinceLabel = sinceIsoDate ? sinceIsoDate.slice(0, 10) : '2026-12-01';
  const prompt = Array.of(
    'Use Google Search on ramint.gov.au, onlinecoin.club, and numista.com to list ONLY verified new Australian legal-tender coins and multi-coin sets released by the Royal Australian Mint (RAM) since ' + sinceLabel + ' (excluding bullion coins, Chinese Lunar coins, PNC stamp/coin covers, and coins/sets with individual coin face value over $50).',
    'ANTI-FABRICATION RULE: Only include releases confirmed on live search results. If none are confirmed since ' + sinceLabel + ', return [] (empty array).',
    'For each release return ONLY year, denomination, name, and releaseType ("Proof", "UNC", or "Circulation").',
    'Return ONLY valid JSON array: [{ "year": "2027", "denomination": "$1", "name": "Official Release Name", "releaseType": "Proof | UNC | Circulation" }]'
  ).join('\n');
  const res = await callGemini({
    prompt,
    images: new Array(),
    jsonMode: true,
    useGoogleSearch: true,
    requireGoogleSearch: true,
    lightThinking: true,
    taskLabel: 'Check RAM Releases Since ' + sinceLabel
  });
  return Array.isArray(res) ? res : new Array();
}

async function aiImportAuCoinFromUrl(pageUrl) {
  const cleanUrl = String(pageUrl || '').trim();
  const prompt = Array.of(
    'Use Google Search to inspect this exact numismatic reference page URL and extract complete Australian coin/variety/error/set details in US DOLLARS (USD):',
    'Target URL: ' + cleanUrl,
    ...AU_REF_HIERARCHY_LINES,
    'TITLE & CLASSIFICATION RULES:',
    '- Format "label" strictly as: [Year] [Denomination] [Official Name / Variety / Pattern / Error] (for single coins, e.g. "1966 50c Elizabeth II 2nd Portrait Pattern") or [Year] [Official Set Name] (for sets).',
    '- Choose "system" from: "Decimal" (circulating/pattern/error 1966+ decimal), "PreDecimal" (1910–1964 £sd), "Uncirculated" (carded/boxed UNC releases), or "Proof" (Proof releases).',
    '- Choose "entryType" from: "error" (for patterns, mules, overdates, or mint errors), "mintmark", "commemorative", "proof", "uncirculated", or "standard".',
    '- Return ONLY valid JSON (no markdown fences, all prices in USD):',
    '{ "system": "Decimal | PreDecimal | Uncirculated | Proof", "denomination": "50c | $1 | Penny | Set | etc", "year": "1966", "mintmark": "Canberra | None | etc", "label": "Standardized Title", "entryType": "error | mintmark | commemorative | proof | uncirculated | standard", "mintage": "Official mintage figure", "composition": "Single exact metal composition & weight", "designer": "Obverse & reverse designers", "priceAud": 0.0, "uncPriceAud": 0.0, "howToSpot": "Detailed identification & variety/error spot guide", "detailPhotos": ["reverseUrl", "obverseUrl"] }'
  ).join('\n');
  return await callGemini({
    prompt,
    images: new Array(),
    jsonMode: true,
    useGoogleSearch: true,
    requireGoogleSearch: true,
    lightThinking: false,
    taskLabel: 'Import AU Coin URL: ' + cleanUrl
  });
}


