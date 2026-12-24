// au-catalog.js — Custom Standard Reverse PNGs, Fallback SVGs & AU Catalog

function buildCoinSvg({ denom, label, sub = '', color = '#cbd5e1', ring = '#94a3b8', badge = '' }) {
  const safeDenom = String(denom).slice(0, 6);
  const safeSub = String(sub || label).slice(0, 18);
  const badgeMarkup = badge
    ? '<rect x="26" y="83" width="68" height="16" rx="8" fill="#0f172a"/><text x="60" y="94" font-family="sans-serif" font-weight="700" font-size="8.5" text-anchor="middle" fill="#fbbf24">' + badge + '</text>'
    : '';

  const ns = 'http:' + '//' + ['www', 'w3', 'org'].join('.') + '/2000/svg';
  const svgStr =
    '<svg xmlns="' + ns + '" viewBox="0 0 120 120">' +
    '<defs><radialGradient id="g" cx="35%" cy="30%" r="70%">' +
    '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.45"/>' +
    '<stop offset="65%" stop-color="' + color + '"/>' +
    '<stop offset="100%" stop-color="' + ring + '"/>' +
    '</radialGradient></defs>' +
    '<circle cx="60" cy="60" r="56" fill="url(#g)" stroke="' + ring + '" stroke-width="3"/>' +
    '<circle cx="60" cy="60" r="49" fill="none" stroke="#0f172a" stroke-opacity="0.22" stroke-width="1.5" stroke-dasharray="3,2"/>' +
    '<text x="60" y="54" font-family="sans-serif" font-weight="800" font-size="22" text-anchor="middle" fill="#0f172a">' + safeDenom + '</text>' +
    '<text x="60" y="74" font-family="sans-serif" font-weight="600" font-size="9.5" text-anchor="middle" fill="#1e293b">' + safeSub + '</text>' +
    badgeMarkup +
    '</svg>';

  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svgStr);
}

function getStandardCoinAssetPath(denomination, year) {
  const d = String(denomination || '').toLowerCase();
  const y = parseInt(year, 10) || 0;
  if (d === '1c') return './images/std-1c.png';
  if (d === '2c') return './images/std-2c.jpg';
  if (d === '5c') return './images/std-5c.jpg';
  if (d === '10c') return './images/std-10c.jpg';
  if (d === '20c') return './images/std-20c.jpg';
  if (d === '50c') return y === 1966 ? './images/round-50c.png' : './images/std-50c.jpg';
  if (d === '$1') return './images/std-1d.jpg';
  if (d === '$2') return './images/std-2d.jpg';
  if (d === 'halfpenny') return y <= 1938 ? './images/std-halfpenny-early.png' : './images/std-halfpenny-late.png';
  if (d === 'penny') return y <= 1936 ? './images/std-penny-early.png' : './images/std-penny-late.png';
  if (d === 'threepence') return y <= 1936 ? './images/std-threepence-early.png' : './images/std-threepence-late.png';
  if (d === 'sixpence') return './images/std-sixpence.png';
  if (d === 'shilling') return y <= 1936 ? './images/std-shilling-early.png' : './images/std-shilling-late.png';
  if (d === 'florin') return y <= 1936 ? './images/std-florin-early.png' : './images/std-florin-late.png';
  if (d === 'crown') return './images/std-crown.png';
  return '';
}


const AU_DENOMINATIONS = {
  Decimal: [
    { id: '1c', name: '1 Cent', metal: 'Bronze', color: '#d97706', ring: '#92400e', order: 1 },
    { id: '2c', name: '2 Cents', metal: 'Bronze', color: '#d97706', ring: '#92400e', order: 2 },
    { id: '5c', name: '5 Cents', metal: 'Cupro-Nickel', color: '#e2e8f0', ring: '#64748b', order: 3 },
    { id: '10c', name: '10 Cents', metal: 'Cupro-Nickel', color: '#e2e8f0', ring: '#64748b', order: 4 },
    { id: '20c', name: '20 Cents', metal: 'Cupro-Nickel', color: '#e2e8f0', ring: '#64748b', order: 5 },
    { id: '50c', name: '50 Cents', metal: 'Silver / Cupro-Nickel', color: '#e2e8f0', ring: '#64748b', order: 6 },
    { id: '$1', name: '1 Dollar', metal: 'Aluminium-Bronze', color: '#eab308', ring: '#a16207', order: 7 },
    { id: '$2', name: '2 Dollars', metal: 'Aluminium-Bronze', color: '#eab308', ring: '#a16207', order: 8 },
    { id: '$5', name: '5 Dollars', metal: 'Aluminium-Bronze / Bi-Metal', color: '#eab308', ring: '#a16207', order: 9 }
  ],
  PreDecimal: [
    { id: 'Halfpenny', name: 'Halfpenny', metal: 'Bronze', color: '#b45309', ring: '#78350f', order: 1 },
    { id: 'Penny', name: 'Penny', metal: 'Bronze', color: '#b45309', ring: '#78350f', order: 2 },
    { id: 'Threepence', name: 'Threepence', metal: '92.5% / 50% Silver', color: '#f1f5f9', ring: '#94a3b8', order: 3 },
    { id: 'Sixpence', name: 'Sixpence', metal: '92.5% / 50% Silver', color: '#f1f5f9', ring: '#94a3b8', order: 4 },
    { id: 'Shilling', name: 'Shilling', metal: '92.5% / 50% Silver', color: '#f1f5f9', ring: '#94a3b8', order: 5 },
    { id: 'Florin', name: 'Florin', metal: '92.5% / 50% Silver', color: '#f1f5f9', ring: '#94a3b8', order: 6 },
    { id: 'Crown', name: 'Crown', metal: '92.5% Silver', color: '#f8fafc', ring: '#64748b', order: 7 },
    { id: 'Half Sovereign', name: 'Half Sovereign', metal: '.917 Gold', color: '#f59e0b', ring: '#b45309', order: 8 },
    { id: 'Sovereign', name: 'Sovereign', metal: '.917 Gold', color: '#f59e0b', ring: '#b45309', order: 9 }
  ]
};

function getDenomRank(denom) {
  const all = [...AU_DENOMINATIONS.PreDecimal, ...AU_DENOMINATIONS.Decimal];
  const found = all.find((d) => d.id.toLowerCase() === String(denom || '').toLowerCase());
  return found ? found.order : 99;
}
function buildStarterAuCatalogArray() {
  const entries = [];
  const add = (item) => {
    const meta = AU_DENOMINATIONS[item.system].find((d) => d.id === item.denomination) || { color: '#cbd5e1', ring: '#94a3b8', metal: '' };
    const isSpecial = Boolean(item.isDistinctDesign || item.entryType === 'error' || item.entryType === 'mintmark' || item.entryType === 'commemorative');
    const badgeText = item.entryType === 'error' ? 'ERROR' : (item.mintmark && item.mintmark !== 'None' ? 'MM: ' + item.mintmark : (isSpecial ? 'SPECIAL' : ''));
    const fallbackSvg = buildCoinSvg({
      denom: item.denomination,
      label: item.year,
      sub: isSpecial ? (item.shortLabel || item.label) : 'Standard Design',
      color: meta.color,
      ring: meta.ring,
      badge: badgeText
    });
    const customPng = (!isSpecial || item.key === 'AU_DEC_50C_1966_ROUND')
      ? getStandardCoinAssetPath(item.denomination, item.year)
      : '';

    entries.push({
      key: item.key,
      system: item.system,
      denomination: item.denomination,
      year: String(item.year),
      mintmark: item.mintmark || 'None',
      label: item.label,
      shortLabel: item.shortLabel || item.label,
      entryType: item.entryType || 'standard',
      isDistinctDesign: isSpecial,
      priceAud: item.defaultPriceAud || 2,
      uncPriceAud: Math.round((item.defaultPriceAud || 2) * 3),
      mintage: item.mintage || '',
      composition: meta.metal || '',
      designer: '',
      howToSpot: item.howToSpot || '',
      image: customPng || fallbackSvg,
      fallbackImage: fallbackSvg,
      updatedAt: new Date().toISOString()
    });
  };

  for (let y = 1966; y <= 1991; y++) {
    if (y !== 1986) add({ key: 'AU_DEC_1C_' + y, system: 'Decimal', denomination: '1c', year: y, label: y + ' 1 Cent', defaultPriceAud: y === 1968 ? 4 : 1 });
    if (![1986, 1987, 1990].includes(y)) add({ key: 'AU_DEC_2C_' + y, system: 'Decimal', denomination: '2c', year: y, label: y + ' 2 Cents', defaultPriceAud: y === 1968 ? 5 : 1 });
  }

  for (let y = 1966; y <= 2026; y++) {
    if (![1985, 1986, 2017].includes(y)) {
      add({ key: 'AU_DEC_5C_' + y, system: 'Decimal', denomination: '5c', year: y, label: y === 2016 ? '2016 Decimal Changeover 5c' : y + ' 5 Cents', entryType: y === 2016 ? 'commemorative' : 'standard', isDistinctDesign: y === 2016, defaultPriceAud: y === 1972 ? 8 : 1 });
    }
    if (![1986, 1987, 1995, 1996].includes(y)) {
      add({ key: 'AU_DEC_10C_' + y, system: 'Decimal', denomination: '10c', year: y, label: y === 2016 ? '2016 Decimal Changeover 10c' : y + ' 10 Cents', entryType: y === 2016 ? 'commemorative' : 'standard', isDistinctDesign: y === 2016, defaultPriceAud: y === 1985 || y === 2011 ? 3 : 1 });
    }
    if (![1986, 1987, 1989, 1990, 1991, 1992, 1993].includes(y)) {
      const c20 = { 1995: '1995 UN 50th 20c', 2001: '2001 Federation 20c', 2003: '2003 Volunteers 20c', 2005: '2005 Coming Home 20c', 2010: '2010 ATO 20c', 2011: '2011 Royal Wedding 20c', 2013: '2013 Canberra Centenary 20c', 2016: '2016 Decimal Changeover 20c' }[y];
      add({ key: 'AU_DEC_20C_' + y, system: 'Decimal', denomination: '20c', year: y, label: c20 || y + ' 20 Cents', entryType: c20 ? 'commemorative' : 'standard', isDistinctDesign: Boolean(c20), defaultPriceAud: 1 });
    }
  }
  add({ key: 'AU_DEC_20C_1966_WAVY', system: 'Decimal', denomination: '20c', year: 1966, mintmark: 'London', label: '1966 20c Wavy Baseline "2" Error', shortLabel: 'Wavy 2 Error', entryType: 'error', isDistinctDesign: true, defaultPriceAud: 350, howToSpot: 'Curved baseline on the "2" in 20.' });

  add({ key: 'AU_DEC_50C_1966_ROUND', system: 'Decimal', denomination: '50c', year: 1966, label: '1966 Round 80% Silver 50c', shortLabel: '1966 Round 50c', entryType: 'commemorative', isDistinctDesign: true, defaultPriceAud: 22 });
  const c50 = { 1970: '1970 Captain Cook 50c', 1977: '1977 Silver Jubilee 50c', 1981: '1981 Royal Wedding 50c', 1982: '1982 Commonwealth Games 50c', 1988: '1988 Bicentenary 50c', 1991: '1991 Decimal 25th Ram 50c', 1994: '1994 Year of Family 50c', 1995: '1995 Weary Dunlop 50c', 1998: '1998 Bass & Flinders 50c', 2000: '2000 Millennium 50c', 2001: '2001 Federation 50c', 2002: '2002 Year of Outback 50c', 2004: '2004 Student Design 50c', 2005: '2005 WWII Remembrance 50c', 2010: '2010 Australia Day 50c', 2014: '2014 AIATSIS 50c', 2016: '2016 Decimal Changeover 50c', 2019: '2019 Indigenous Languages 50c' };
  for (let y = 1969; y <= 2026; y++) {
    if (![1986, 1987, 1989, 1990, 1992].includes(y)) {
      add({ key: 'AU_DEC_50C_' + y, system: 'Decimal', denomination: '50c', year: y, label: c50[y] || y + ' 50 Cents', entryType: c50[y] ? 'commemorative' : 'standard', isDistinctDesign: Boolean(c50[y]), defaultPriceAud: y === 1985 || y === 1993 ? 4 : 2 });
    }
  }
  add({ key: 'AU_DEC_50C_2000_INCFLAG', system: 'Decimal', denomination: '50c', year: 2000, label: '2000 Millennium 50c Incused Flag Error', shortLabel: 'Incused Flag', entryType: 'error', isDistinctDesign: true, defaultPriceAud: 65, howToSpot: 'Cross of St George on the Australian flag is recessed instead of raised.' });

  const c1d = { 1986: '1986 Year of Peace $1', 1988: '1988 First Fleet Kangaroo $1', 1993: '1993 Landcare $1', 1996: '1996 Henry Parkes $1', 1997: '1997 Kingsford Smith $1', 1999: '1999 Older Persons $1', 2001: '2001 Federation $1', 2003: '2003 Volunteers / Suffragettes $1', 2005: '2005 Gallipoli Dancing Man $1', 2007: '2007 APEC $1', 2008: '2008 Scouting $1', 2014: '2014 ANZAC Centenary $1', 2016: '2016 Decimal Changeover $1', 2019: '2019 35th Mob of Roos (A/U/S) $1', 2020: '2020 Qantas Centenary $1', 2022: '2022 Frontline Workers $1' };
  for (let y = 1984; y <= 2026; y++) {
    if (![1987, 1989, 1990, 1991, 1992].includes(y)) {
      add({ key: 'AU_DEC_1D_' + y, system: 'Decimal', denomination: '$1', year: y, label: c1d[y] || y + ' 1 Dollar', entryType: c1d[y] ? 'commemorative' : 'standard', isDistinctDesign: Boolean(c1d[y]), defaultPriceAud: 2 });
    }
  }
  add({ key: 'AU_DEC_1D_2000_MULE', system: 'Decimal', denomination: '$1', year: 2000, label: '2000 $1 / 10c Obverse Mule Error', shortLabel: '$1/10c Mule', entryType: 'error', isDistinctDesign: true, defaultPriceAud: 1800, howToSpot: 'Distinct double rim on the obverse caused by a smaller 10c obverse die.' });

  const c2d = { 2012: '2012 Red Poppy $2', 2013: '2013 Purple Coronation $2', 2014: '2014 Green Dove $2', 2015: '2015 Red Flanders / ANZAC $2', 2016: '2016 Olympic Rings / Changeover $2', 2017: '2017 Possum Magic / Rosemary $2', 2018: '2018 Invictus / Armistice $2', 2019: '2019 Police / Mr Squiggle $2', 2020: '2020 Firefighters / T20 Cricket $2', 2021: '2021 Indigenous Service / Ambulance $2', 2022: '2022 Honey Bee / Frontline $2', 2023: '2023 Matildas / Vegemite $2' };
  for (let y = 1988; y <= 2026; y++) {
    if (![1991, 1993].includes(y)) {
      add({ key: 'AU_DEC_2D_' + y, system: 'Decimal', denomination: '$2', year: y, label: c2d[y] || y + ' 2 Dollars', entryType: c2d[y] ? 'commemorative' : 'standard', isDistinctDesign: Boolean(c2d[y]), defaultPriceAud: c2d[y] ? 6 : 3 });
    }
  }

  const c5d = [
    { year: 1988, label: '1988 Parliament House Opening $5', shortLabel: '1988 Parliament', price: 10 },
    { year: 1990, label: '1990 ANZAC 75th Anniversary $5', shortLabel: '1990 ANZAC', price: 12 },
    { year: 1992, label: '1992 International Year of Space $5', shortLabel: '1992 Space', price: 12 },
    { year: 1994, label: '1994 Enfranchisement of Women $5', shortLabel: '1994 Women Vote', price: 12 },
    { year: 1996, label: '1996 Sir Donald Bradman $5', shortLabel: '1996 Bradman', price: 15 },
    { year: 1998, label: '1998 Royal Flying Doctor Service $5', shortLabel: '1998 RFDS', price: 14 },
    { year: 2000, label: '2000 Phar Lap $5', shortLabel: '2000 Phar Lap', price: 15 },
    { year: 2001, label: '2001 Centenary of Federation Finale $5', shortLabel: '2001 Finale', price: 14 },
    { year: 2002, label: '2002 Battle of Sunda Strait $5', shortLabel: '2002 Sunda Strait', price: 15 },
    { year: 2003, label: '2003 Rugby World Cup $5', shortLabel: '2003 Rugby WC', price: 15 },
    { year: 2004, label: '2004 150th Anniversary of Eureka $5', shortLabel: '2004 Eureka', price: 15 },
    { year: 2006, label: '2006 Melbourne Commonwealth Games $5', shortLabel: '2006 Comm Games', price: 14 }
  ];
  for (const item5 of c5d) {
    add({ key: 'AU_DEC_5D_' + item5.year, system: 'Decimal', denomination: '$5', year: item5.year, label: item5.label, shortLabel: item5.shortLabel, entryType: 'commemorative', isDistinctDesign: true, defaultPriceAud: item5.price });
  }
  const skipPre = {
    Halfpenny: new Set('1937 1940 1941 1950 1956 1957 1958'.split(' ').map(Number)),
    Penny: new Set('1937 1945 1954'.split(' ').map(Number)),
    Threepence: new Set('1913 1929 1930 1931 1932 1933 1937 1945 1946'.split(' ').map(Number)),
    Sixpence: new Set('1913 1915 1929 1930 1931 1932 1933 1937 1947 1949'.split(' ').map(Number)),
    Shilling: new Set('1919 1923 1929 1930 1932 1937 1945 1947 1949 1951'.split(' ').map(Number)),
    Florin: new Set('1920 1929 1930 1937 1948 1949 1950 1955'.split(' ').map(Number))
  };
  const preRanges = [
    { denom: 'Halfpenny', start: 1911, end: 1964, price: 3 },
    { denom: 'Penny', start: 1911, end: 1964, price: 3 },
    { denom: 'Threepence', start: 1910, end: 1964, price: 4 },
    { denom: 'Sixpence', start: 1910, end: 1963, price: 5 },
    { denom: 'Shilling', start: 1910, end: 1963, price: 8 },
    { denom: 'Florin', start: 1910, end: 1963, price: 14 }
  ];
  const preCommem = {
    'Halfpenny_1939': '1939 Kangaroo Reverse Halfpenny',
    'Penny_1938': '1938 First Kangaroo Reverse Penny',
    'Shilling_1938': '1938 First Merino Ram Shilling',
    'Florin_1927': '1927 Canberra Parliament House Florin',
    'Florin_1934': '1934-35 Melbourne Centenary Florin',
    'Florin_1951': '1951 Federation Jubilee Florin',
    'Florin_1954': '1954 Royal Visit Lion & Kangaroo Florin'
  };
  const preKeyPrices = {
    'Halfpenny_1923': 1600, 'Penny_1930': 18500, 'Penny_1925': 140, 'Penny_1946': 65,
    'Threepence_1915': 35, 'Sixpence_1918': 25, 'Shilling_1915': 30, 'Shilling_1921': 45,
    'Shilling_1933': 65, 'Florin_1914': 55, 'Florin_1915': 75, 'Florin_1932': 380, 'Florin_1934': 450
  };

  for (const r of preRanges) {
    for (let y = r.start; y <= r.end; y++) {
      if (skipPre[r.denom] && skipPre[r.denom].has(y)) continue;
      const tag = r.denom + '_' + y;
      const comm = preCommem[tag];
      const keyPrice = preKeyPrices[tag];
      add({
        key: 'AU_PRE_' + r.denom.toUpperCase() + '_' + y,
        system: 'PreDecimal',
        denomination: r.denom,
        year: y,
        label: comm || (y + ' ' + r.denom),
        shortLabel: comm || (y + ' ' + r.denom),
        entryType: comm ? 'commemorative' : (keyPrice ? 'mintmark' : 'standard'),
        isDistinctDesign: Boolean(comm || keyPrice),
        defaultPriceAud: keyPrice || r.price
      });
    }
  }

  const preExtra = [
    { denomination: 'Halfpenny', year: 1916, mintmark: 'Calcutta (I)', label: '1916 Halfpenny Mule (1/4 Anna Obverse)', shortLabel: '1916 Mule', entryType: 'error', isDistinctDesign: true, defaultPriceAud: 3500 },
    { denomination: 'Halfpenny', year: 1942, mintmark: 'Bombay (I)', label: '1942 (I) Bombay Mint Halfpenny', entryType: 'mintmark', defaultPriceAud: 6 },
    { denomination: 'Penny', year: 1920, mintmark: 'Sydney', label: '1920 Sydney Mint Penny', entryType: 'mintmark', defaultPriceAud: 14 },
    { denomination: 'Penny', year: 1933, mintmark: 'Melbourne', label: '1933/2 Overdate Penny Error', shortLabel: '1933/2 Overdate', entryType: 'error', isDistinctDesign: true, defaultPriceAud: 95 },
    { denomination: 'Penny', year: 1942, mintmark: 'Perth (Y.)', label: '1942 (Y.) Perth Mint Penny', entryType: 'mintmark', defaultPriceAud: 5 },
    { denomination: 'Threepence', year: 1922, mintmark: 'Melbourne', label: '1922/1 Overdate Threepence Error', shortLabel: '1922/1 Overdate', entryType: 'error', isDistinctDesign: true, defaultPriceAud: 2200 },
    { denomination: 'Threepence', year: 1942, mintmark: 'Denver (D)', label: '1942 (D) Denver Mint Threepence', entryType: 'mintmark', defaultPriceAud: 8 },
    { denomination: 'Sixpence', year: 1942, mintmark: 'Denver (D)', label: '1942 (D) Denver Mint Sixpence', entryType: 'mintmark', defaultPriceAud: 10 },
    { denomination: 'Crown', year: 1937, mintmark: 'Melbourne', label: '1937 George VI Coronation Crown', shortLabel: '1937 Crown', entryType: 'standard', defaultPriceAud: 65 },
    { denomination: 'Crown', year: 1938, mintmark: 'Melbourne', label: '1938 Key Date Crown', shortLabel: '1938 Key Crown', entryType: 'mintmark', isDistinctDesign: true, defaultPriceAud: 260 },
    { denomination: 'Sovereign', year: 1911, mintmark: 'Sydney (S)', label: '1911-S George V Gold Sovereign', shortLabel: '1911-S Sovereign', entryType: 'mintmark', isDistinctDesign: true, defaultPriceAud: 1150 }
  ];
  for (const p of preExtra) {
    add({
      key: 'AU_PRE_' + p.denomination.toUpperCase().replace(/\s+/g, '') + '_' + p.year + '_' + p.mintmark.toUpperCase().replace(/[^A-Z0-9]/g, ''),
      system: 'PreDecimal',
      ...p
    });
  }

  return entries;
}

const AU_CATALOG = buildStarterAuCatalogArray();
const AU_CATALOG_MAP = Object.fromEntries(AU_CATALOG.map((e) => [e.key, e]));
async function getLiveAuChecklist() {
  if (db.auChecklist) {
    const existing = await db.auChecklist.toArray();
    const existingMap = new Map(existing.map((e) => [e.key, e]));
    if (typeof AU_CATALOG !== 'undefined') {
      const toPut = [];
      for (const catEntry of AU_CATALOG) {
        const cur = existingMap.get(catEntry.key);
        if (!cur) {
          toPut.push(catEntry);
        } else {
          const y = parseInt(cur.year, 10) || 0;
          const fixedSys = (y > 0 && y < 1966) ? 'PreDecimal' : cur.system;
          const needsImgSync = (!cur.image || cur.image.startsWith('data:image/svg+xml')) && !catEntry.image.startsWith('data:image/svg+xml');
          if (fixedSys !== cur.system || needsImgSync) {
            toPut.push({
              ...cur,
              system: fixedSys,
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
      groups.push({ headerTitle: y + ' ' + (APP_STATE.auSystem === 'PreDecimal' ? 'Pre-Decimal' : 'Decimal'), headerSub: ownedCount + ' / ' + groupItems.length + ' Owned', headerDenom: '', items: sortEntries(groupItems) });
    }
  }

  let draftAuSearch = APP_STATE.auSearch;
  const runAuSearch = () => { APP_STATE.auSearch = draftAuSearch; renderApp(); };

  const selectorItems = APP_STATE.auGroupMode === 'denomination'
    ? denomOrder.map((d) => {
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
          el('span', { className: 'text-[10px] font-bold whitespace-nowrap', text: d })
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
    const stock = ownedByKey[entry.key] || [];
    const isOwned = stock.length > 0;
    const isSpecial = entry.isDistinctDesign || entry.entryType !== 'standard';
    const cost = entry.priceAud || entry.defaultPriceAud || 2;
    const imgEl = (src, cls) => {
      const node = el('img', { src, className: cls });
      if (entry.fallbackImage) node.onerror = () => { node.src = entry.fallbackImage; };
      return node;
    };

    if (isOwned) {
      const best = stock[0];
      return el('div', { className: 'bg-white rounded-2xl border border-emerald-200/80 p-2.5 flex items-center gap-3 shadow-xs active:bg-slate-50 cursor-pointer', onclick: () => pushView({ screen: 'auStock', key: entry.key }) }, [
        el('div', { className: 'w-12 h-12 shrink-0 coin-well rounded-full overflow-hidden border border-slate-600' }, [imgEl(resolveListThumbnail(best) || entry.image, 'w-full h-full coin-circle')]),
        el('div', { className: 'min-w-0 flex-1' }, [
          el('div', { className: 'flex items-center gap-1.5' }, [el('span', { className: 'w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] flex items-center justify-center shrink-0', text: '✓' }), el('span', { className: 'font-bold text-xs text-slate-900 truncate', text: entry.label })]),
          el('div', { className: 'text-[11px] text-slate-600 mt-1 flex items-center gap-1.5 flex-wrap' }, ['Stock: ', el('b', { text: String(stock.length) }), ' • Best: ', el('span', { className: 'font-bold px-1.5 py-0.5 rounded border text-[10px] ' + getGradeBadgeClass(best.grade), text: best.grade })])
        ]),
        el('div', { className: 'text-right shrink-0' }, [el('div', { className: 'font-extrabold text-xs text-slate-900', text: formatMoney(best.valueAud) }), el('div', { className: 'text-[10px] text-blue-600 font-semibold', text: 'Stock ›' })])
      ]);
    }

    const badgeNode = entry.entryType === 'error'
      ? el('span', { className: 'text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200', text: 'Error' })
      : entry.entryType === 'commemorative'
      ? el('span', { className: 'text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200', text: 'Commemorative' })
      : entry.mintmark && entry.mintmark !== 'None'
      ? el('span', { className: 'text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200', text: 'MM: ' + entry.mintmark })
      : el('span', { className: 'text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-500', text: 'Needed' });

    return el('div', { className: 'bg-white rounded-2xl border border-slate-200/90 p-2.5 flex items-center gap-3 shadow-xs active:bg-slate-50 cursor-pointer', onclick: () => pushView({ screen: 'auNeeded', key: entry.key }) }, [
      el('div', { className: 'w-12 h-12 shrink-0 ' + (isSpecial ? 'coin-well border border-slate-600' : 'bg-slate-100 border border-slate-200') + ' rounded-full overflow-hidden flex items-center justify-center' }, [
        imgEl(entry.image, 'w-full h-full coin-circle')
      ]),
      el('div', { className: 'min-w-0 flex-1' }, [
        el('div', { className: 'font-bold text-xs text-slate-900 truncate', text: entry.label }),
        el('div', { className: 'text-[11px] text-slate-500 mt-0.5' }, [entry.denomination + ' • Date: ', el('b', { text: String(entry.year) })]),
        el('div', { className: 'mt-1' }, [badgeNode])
      ]),
      el('div', { className: 'text-right shrink-0 flex items-center gap-1' }, [
        el('div', {}, [el('div', { className: 'font-extrabold text-xs text-slate-900', text: formatMoney(cost) }), el('div', { className: 'text-[9px] text-slate-400', text: 'Est. Cost' })]),
        el('span', { className: 'text-slate-400 text-xs', text: '›' })
      ])
    ]);
  };
