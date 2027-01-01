// au-catalog.js — Complete Australian Decimal, UNC, Proof & Pre-Decimal Catalog

function buildCoinSvg({ denom, label, sub = '', color = '#cbd5e1', ring = '#94a3b8', badge = '' }) {
  const safeDenom = String(denom).slice(0, 6);
  const safeSub = String(sub || label).slice(0, 18);
  const badgeMarkup = badge
    ? '<rect x="26" y="83" width="68" height="16" rx="8" fill="#0f172a"/><text x="60" y="94" font-family="sans-serif" font-weight="700" font-size="8.5" text-anchor="middle" fill="#fbbf24">' + badge + '</text>'
    : '';
  const ns = 'http:' + '//' + Array.of('www', 'w3', 'org').join('.') + '/2000/svg';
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
    badgeMarkup + '</svg>';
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
  if (d === '$5') return './images/std-5d.png';
  if (d === 'halfpenny') return y <= 1938 ? './images/std-halfpenny-early.png' : './images/std-halfpenny-late.png';
  if (d === 'penny') return y <= 1936 ? './images/std-penny-early.png' : './images/std-penny-late.png';
  if (d === 'threepence') return y <= 1936 ? './images/std-threepence-early.png' : './images/std-threepence-late.png';
  if (d === 'sixpence') return './images/std-sixpence.png';
  if (d === 'shilling') return y <= 1936 ? './images/std-shilling-early.png' : './images/std-shilling-late.png';
  if (d === 'florin') return y <= 1936 ? './images/std-florin-early.png' : './images/std-florin-late.png';
  if (d === 'crown') return './images/std-crown.png';
  if (d === 'sovereign') return './images/std-sovereign.png';
  if (d === 'half sovereign') return './images/std-halfsovereign.png';
  return '';
}

const AU_DENOMINATIONS = {
  Decimal: Array.of(
    { id: '1c', name: '1 Cent', metal: 'Bronze', color: '#d97706', ring: '#92400e', order: 1 },
    { id: '2c', name: '2 Cents', metal: 'Bronze', color: '#d97706', ring: '#92400e', order: 2 },
    { id: '5c', name: '5 Cents', metal: 'Cupro-Nickel', color: '#e2e8f0', ring: '#64748b', order: 3 },
    { id: '10c', name: '10 Cents', metal: 'Cupro-Nickel', color: '#e2e8f0', ring: '#64748b', order: 4 },
    { id: '20c', name: '20 Cents', metal: 'Cupro-Nickel', color: '#e2e8f0', ring: '#64748b', order: 5 },
    { id: '50c', name: '50 Cents', metal: 'Silver / Cupro-Nickel', color: '#e2e8f0', ring: '#64748b', order: 6 },
    { id: '$1', name: '1 Dollar', metal: 'Aluminium-Bronze', color: '#eab308', ring: '#a16207', order: 7 },
    { id: '$2', name: '2 Dollars', metal: 'Aluminium-Bronze', color: '#eab308', ring: '#a16207', order: 8 }
  ),
    Uncirculated: Array.of(
    { id: 'Set', name: 'Uncirculated Sets', metal: 'Multi-Coin Set', color: '#38bdf8', ring: '#0284c7', order: 1 },
    { id: '20c', name: '20c Uncirculated (Carded)', metal: 'Cupro-Nickel', color: '#e2e8f0', ring: '#64748b', order: 2 },
    { id: '50c', name: '50c Uncirculated (Carded)', metal: 'Cupro-Nickel', color: '#e2e8f0', ring: '#64748b', order: 3 },
    { id: '$1', name: '$1 Uncirculated (Carded)', metal: 'Aluminium-Bronze', color: '#eab308', ring: '#a16207', order: 4 },
    { id: '$2', name: '$2 Uncirculated (Carded)', metal: 'Aluminium-Bronze', color: '#eab308', ring: '#a16207', order: 5 },
    { id: '$5', name: '$5 Uncirculated', metal: 'Aluminium-Bronze', color: '#eab308', ring: '#a16207', order: 6 }
  )
};
AU_DENOMINATIONS.Proof = Array.of(
  { id: 'Set', name: 'Proof Sets', metal: 'Proof Multi-Coin Set', color: '#a855f7', ring: '#6b21a8', order: 1 },
  { id: '50c', name: '50c Proof', metal: 'Silver .800', color: '#e2e8f0', ring: '#64748b', order: 2 },
  { id: '$1', name: '$1 Proof', metal: 'Silver .925', color: '#eab308', ring: '#a16207', order: 3 },
  { id: '$2', name: '$2 Proof', metal: 'Aluminium-Bronze', color: '#eab308', ring: '#a16207', order: 4 },
  { id: '$5', name: '$5 Proof', metal: 'Silver .999', color: '#eab308', ring: '#a16207', order: 5 },
  { id: '$10', name: '$10 Silver Proof', metal: 'Silver .925', color: '#f1f5f9', ring: '#64748b', order: 6 },
  { id: '$20', name: '$20 Silver Proof', metal: 'Silver .999', color: '#f1f5f9', ring: '#64748b', order: 7 },
  { id: '$25', name: '$25 Proof', metal: 'Silver .999', color: '#f1f5f9', ring: '#64748b', order: 8 }
);

AU_DENOMINATIONS.PreDecimal = Array.of(
  { id: 'Halfpenny', name: 'Halfpenny', metal: 'Bronze', color: '#b45309', ring: '#78350f', order: 1 },
  { id: 'Penny', name: 'Penny', metal: 'Bronze', color: '#b45309', ring: '#78350f', order: 2 },
  { id: 'Threepence', name: 'Threepence', metal: 'Silver .925', color: '#f1f5f9', ring: '#94a3b8', order: 3 },
  { id: 'Sixpence', name: 'Sixpence', metal: 'Silver .925', color: '#f1f5f9', ring: '#94a3b8', order: 4 },
  { id: 'Shilling', name: 'Shilling', metal: 'Silver .925', color: '#f1f5f9', ring: '#94a3b8', order: 5 },
  { id: 'Florin', name: 'Florin', metal: 'Silver .925', color: '#f1f5f9', ring: '#94a3b8', order: 6 },
  { id: 'Crown', name: 'Crown', metal: 'Silver .925', color: '#f8fafc', ring: '#64748b', order: 7 },
  { id: 'Half Sovereign', name: 'Half Sovereign', metal: 'Gold .917', color: '#f59e0b', ring: '#b45309', order: 8 },
  { id: 'Sovereign', name: 'Sovereign', metal: 'Gold .917', color: '#f59e0b', ring: '#b45309', order: 9 }
);

function getDenomRank(denom) {
  const all = Array.of(...AU_DENOMINATIONS.PreDecimal, ...AU_DENOMINATIONS.Decimal);
  const found = all.find((d) => d.id.toLowerCase() === String(denom || '').toLowerCase());
  return found ? found.order : 99;
}

function buildStarterAuCatalogArray() {
  const entries = new Array();
  const add = (item) => {
    const meta = (AU_DENOMINATIONS[item.system] && AU_DENOMINATIONS[item.system].find((d) => d.id === item.denomination)) || { color: '#cbd5e1', ring: '#94a3b8', metal: '' };
    const isSpecial = Boolean(item.isDistinctDesign || item.entryType === 'error' || item.entryType === 'mintmark' || item.entryType === 'commemorative' || item.entryType === 'uncirculated' || item.entryType === 'proof');
    const badgeText = item.entryType === 'error' ? 'ERROR' : (item.mintmark && item.mintmark !== 'None' ? 'MM: ' + item.mintmark : (item.system === 'Proof' ? 'PROOF' : item.system === 'Uncirculated' ? 'UNC' : (isSpecial ? 'SPECIAL' : '')));
    const fallbackSvg = buildCoinSvg({ denom: item.denomination, label: item.year, sub: isSpecial ? (item.shortLabel || item.label) : 'Standard Design', color: meta.color, ring: meta.ring, badge: badgeText });
    const useStdAsset = !item.isDistinctDesign && (item.system === 'Decimal' || item.system === 'PreDecimal');
    const customPng = (useStdAsset || item.key === 'AU_DEC_50C_1966_ROUND' || item.denomination === 'Sovereign' || item.denomination === 'Half Sovereign')
      ? getStandardCoinAssetPath(item.denomination, item.year)
      : '';
    entries.push({
      key: item.key, system: item.system, denomination: item.denomination, year: String(item.year),
      mintmark: item.mintmark || 'None', label: item.label, shortLabel: item.shortLabel || item.label,
      entryType: item.entryType || 'standard', isDistinctDesign: Boolean(item.isDistinctDesign),
      priceAud: item.defaultPriceAud || 2, uncPriceAud: Math.round((item.defaultPriceAud || 2) * 3),
      mintage: item.mintage || '',
      composition: item.composition || (
        (item.denomination === '50c' && Number(item.year) === 1966) ? 'Silver .800' :
        item.denomination === '50c' ? 'Cupro-Nickel' :
        new Set('Threepence,Sixpence,Shilling,Florin'.split(',')).has(item.denomination) ? (Number(item.year) <= 1945 ? 'Silver .925' : 'Silver .500') :
        (meta.metal || '')
      ),
      designer: '', howToSpot: item.howToSpot || '', detailPhotos: new Array(),
      image: customPng || fallbackSvg, fallbackImage: fallbackSvg, updatedAt: new Date().toISOString()
    });
  };

  const addCommBatch = (denom, rows, defaultP) => {
    rows.forEach((line, idx) => {
      const parts = line.split('|');
      const yr = parseInt(parts.at(0), 10);
      const title = parts.at(1);
      const price = parts.at(2) ? Number(parts.at(2)) : defaultP;
      const slug = title.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 26) + '_' + idx;
      add({ key: 'AU_DEC_' + denom.replace('$', 'D').toUpperCase() + '_' + yr + '_' + slug, system: 'Decimal', denomination: denom, year: yr, label: yr + ' ' + denom + ' ' + title, shortLabel: title, entryType: 'commemorative', isDistinctDesign: true, defaultPriceAud: price });
    });
  };

  const skip2c = new Set('1986 1987 1990'.split(' ').map(Number));
  for (let y = 1966; y <= 1991; y++) {
    if (y !== 1986) add({ key: 'AU_DEC_1C_' + y, system: 'Decimal', denomination: '1c', year: y, label: y + ' 1 Cent', defaultPriceAud: y === 1968 ? 4 : 1 });
    if (!skip2c.has(y)) add({ key: 'AU_DEC_2C_' + y, system: 'Decimal', denomination: '2c', year: y, label: y + ' 2 Cents', defaultPriceAud: y === 1968 ? 5 : 1 });
  }

  const skip5 = new Set('1985 1986 2017'.split(' ').map(Number));
  const skip10 = new Set('1986 1987 1995 1996'.split(' ').map(Number));
  const skip20 = new Set('1986 1987 1989 1990 1991 1992 1993'.split(' ').map(Number));
  for (let y = 1966; y <= 2026; y++) {
    if (!skip5.has(y)) add({ key: 'AU_DEC_5C_' + y, system: 'Decimal', denomination: '5c', year: y, label: y + ' 5 Cents', defaultPriceAud: y === 1972 ? 8 : 1 });
    if (!skip10.has(y)) add({ key: 'AU_DEC_10C_' + y, system: 'Decimal', denomination: '10c', year: y, label: y + ' 10 Cents', defaultPriceAud: y === 1985 || y === 2011 ? 3 : 1 });
    if (!skip20.has(y)) add({ key: 'AU_DEC_20C_' + y, system: 'Decimal', denomination: '20c', year: y, label: y + ' 20 Cents', defaultPriceAud: 1 });
  }
  add({ key: 'AU_DEC_20C_1966_WAVY', system: 'Decimal', denomination: '20c', year: 1966, mintmark: 'London', label: '1966 20c Wavy Baseline "2" Error', shortLabel: 'Wavy 2 Error', entryType: 'error', isDistinctDesign: true, defaultPriceAud: 350, howToSpot: 'Curved baseline on the "2" in 20.' });
  addCommBatch('5c', Array.of('2016|50th Anniversary of Decimal Currency|2'), 2);
  addCommBatch('10c', Array.of('2016|50th Anniversary of Decimal Currency|2'), 2);
  addCommBatch('20c', Array.of(
    '1995|50th Anniversary of the United Nations|2', '2001|Centenary of Federation – Australian Capital Territory|3',
    '2001|Centenary of Federation – New South Wales|3', '2001|Centenary of Federation – Norfolk Island|3',
    '2001|Centenary of Federation – Northern Territory|3', '2001|Centenary of Federation – Queensland|3',
    '2001|Centenary of Federation – South Australia|3', '2001|Centenary of Federation – Tasmania|3',
    '2001|Centenary of Federation – Victoria|3', '2001|Centenary of Federation – Western Australia|3',
    '2001|Tribute to Sir Donald Bradman|3', '2003|Australia\'s Volunteers|2',
    '2005|60th Anniversary of the End of WWII|2', '2010|Centenary of the Australian Taxation Office|2',
    '2011|100th Anniversary of International Women\'s Day|2', '2011|Royal Wedding|2',
    '2011|10th Anniversary of the International Year of Volunteers|2', '2013|Centenary of Canberra|2',
    '2016|50th Anniversary of Decimal Currency|2'
  ), 2);

  add({ key: 'AU_DEC_50C_1966_ROUND', system: 'Decimal', denomination: '50c', year: 1966, label: '1966 Round 80% Silver 50c', shortLabel: '1966 Round 50c', entryType: 'commemorative', isDistinctDesign: true, defaultPriceAud: 22 });
  const skip50 = new Set('1986 1987 1989 1990 1992'.split(' ').map(Number));
  for (let y = 1969; y <= 2026; y++) {
    if (!skip50.has(y)) add({ key: 'AU_DEC_50C_' + y, system: 'Decimal', denomination: '50c', year: y, label: y + ' 50 Cents', defaultPriceAud: y === 1985 || y === 1993 ? 4 : 2 });
  }
  add({ key: 'AU_DEC_50C_2000_INCFLAG', system: 'Decimal', denomination: '50c', year: 2000, label: '2000 Millennium 50c Incused Flag Error', shortLabel: 'Incused Flag', entryType: 'error', isDistinctDesign: true, defaultPriceAud: 65, howToSpot: 'Cross of St George on the Australian flag is recessed instead of raised.' });
  addCommBatch('50c', Array.of(
    '1970|Bicentenary of Captain James Cook\'s Voyage|4', '1977|Silver Jubilee of Queen Elizabeth II|3',
    '1981|Royal Wedding of Prince Charles and Lady Diana|3', '1982|XII Commonwealth Games|3',
    '1988|Australian Bicentenary|3', '1991|25th Anniversary of Decimal Currency|4',
    '1994|International Year of the Family|3', '1995|50th Anniversary of the End of WWII|3',
    '1998|Bicentenary of Bass and Flinders\' Circumnavigation of Tasmania|3', '2000|Millennium|3',
    '2000|Royal Visit of Queen Elizabeth II|4', '2001|Centenary of Federation – Australia|3',
    '2001|Centenary of Federation – Australian Capital Territory|4', '2001|Centenary of Federation – New South Wales|4',
    '2001|Centenary of Federation – Norfolk Island|4', '2001|Centenary of Federation – Northern Territory|4',
    '2001|Centenary of Federation – Queensland|4', '2001|Centenary of Federation – South Australia|4',
    '2001|Centenary of Federation – Tasmania|4', '2001|Centenary of Federation – Victoria|4',
    '2001|Centenary of Federation – Western Australia|4', '2002|Year of the Outback|3',
    '2003|Australia\'s Volunteers|3', '2004|Primary School Design Competition|3',
    '2005|60th Anniversary of the End of WWII|3', '2005|XVIII Commonwealth Games|3',
    '2010|Australia Day|3', '2014|50th Anniversary of AIATSIS|3',
    '2016|50th Anniversary of Decimal Currency|3', '2017|25th Anniversary of the Mabo Decision & 50th Anniversary of the 1967 Referendum|3',
    '2019|International Year of Indigenous Languages|3', '2024|50th Anniversary of NAIDOC|3', '2026|Unity|3'
  ), 3);
  const skip1d = new Set('1987 1989 1990 1991 1992'.split(' ').map(Number));
  for (let y = 1984; y <= 2026; y++) {
    if (!skip1d.has(y)) add({ key: 'AU_DEC_1D_' + y, system: 'Decimal', denomination: '$1', year: y, label: y + ' $1', defaultPriceAud: 2 });
  }
  add({ key: 'AU_DEC_1D_2000_MULE', system: 'Decimal', denomination: '$1', year: 2000, label: '2000 $1 / 10c Obverse Mule Error', shortLabel: '$1/10c Mule', entryType: 'error', isDistinctDesign: true, defaultPriceAud: 1800, howToSpot: 'Distinct double rim on the obverse caused by a smaller 10c obverse die.' });

  addCommBatch('$1', Array.of(
    '1986|International Year of Peace|3', '1988|Australian Bicentenary|3', '1993|Landcare Australia|3',
    '1996|Sir Henry Parkes|3', '1997|Sir Charles Kingsford Smith|3', '1999|International Year of Older Persons|3',
    '2001|Centenary of Federation|3', '2001|International Year of Volunteers|3', '2002|Year of the Outback|3',
    '2003|Australia\'s Volunteers|3', '2003|Centenary of Women\'s Suffrage|3', '2005|60th Anniversary of the End of WWII|3',
    '2007|APEC Australia|3', '2008|Centenary of Scouting|3', '2009|Centenary of the Age Pension|3',
    '2010|Centenary of Girl Guiding|3', '2011|CHOGM|3', '2014|Centenary of ANZAC|3',
    '2015|Centenary of ANZAC|3', '2016|50th Anniversary of Decimal Currency|4', '2016|Centenary of ANZAC|3',
    '2017|Centenary of ANZAC|3', '2018|Centenary of ANZAC|3',
    '2019|35th Anniversary of the $1 Coin – \'A\' Privy Mark|4', '2019|35th Anniversary of the $1 Coin – \'U\' Privy Mark|4',
    '2019|35th Anniversary of the $1 Coin – \'S\' Privy Mark|4', '2020|Centenary of Qantas|4',
    '2020|Donation Dollar|3', '2021|Donation Dollar|3',
    '2022|Australian Dinosaurs – Australovenator|4', '2022|Australian Dinosaurs – Diamantinasaurus|4',
    '2022|Australian Dinosaurs – Kunbarrasaurus|4', '2022|Australian Dinosaurs – Leaellynasaura|4',
    '2022|Australian Dinosaurs – Elaphrosaurine|4',
    '2023|AFL Premiership|4', '2023|AFLW Premiership|4',
    '2023|FIFA Women\'s World Cup – Matildas Goalkeeper|4', '2023|FIFA Women\'s World Cup – Matildas Heading|4',
    '2023|FIFA Women\'s World Cup – Matildas Shooting|4', '2023|FIFA Women\'s World Cup – Matildas Tackling|4',
    '2024|AFL Premiership|4', '2024|AFLW Premiership|4',
    '2024|Bluey Dollarbucks – Bluey|4', '2024|Bluey Dollarbucks – Bingo|4',
    '2025|The Big Bogan (Aussie Big Things 2)|4', '2025|The Big Bowerbird (Aussie Big Things 2)|4',
    '2025|The Big Bunch of Bananas (Aussie Big Things 2)|4', '2025|The Big Cassowary (Aussie Big Things 2)|4',
    '2025|The Big Chook (Aussie Big Things 2)|4', '2025|The Big Dugong (Aussie Big Things 2)|4',
    '2025|The Big Galah (Aussie Big Things 2)|4', '2025|The Big Marron (Aussie Big Things 2)|4',
    '2025|The Big Peg (Aussie Big Things 2)|4', '2025|The Big Strawberry (Aussie Big Things 2)|4',
    '2026|Mob of Six Roos|4',
    '2019|A – Australia Post (Great Aussie Coin Hunt 1)|4', '2019|B – Boomerang (Great Aussie Coin Hunt 1)|4',
    '2019|C – Cricket (Great Aussie Coin Hunt 1)|4', '2019|D – Didgeridoo (Great Aussie Coin Hunt 1)|4',
    '2019|E – Esky (Great Aussie Coin Hunt 1)|4', '2019|F – Footy (Great Aussie Coin Hunt 1)|4',
    '2019|G – G\'day (Great Aussie Coin Hunt 1)|4', '2019|H – Hills Hoist (Great Aussie Coin Hunt 1)|4',
    '2019|I – Iced VoVo (Great Aussie Coin Hunt 1)|4', '2019|J – Jackaroo & Jillaroo (Great Aussie Coin Hunt 1)|4',
    '2019|K – Kangaroo (Great Aussie Coin Hunt 1)|4', '2019|L – Lamington (Great Aussie Coin Hunt 1)|4',
    '2019|M – Meat Pie (Great Aussie Coin Hunt 1)|4', '2019|N – Neighbours (Great Aussie Coin Hunt 1)|4',
    '2019|O – Outback (Great Aussie Coin Hunt 1)|4', '2019|P – Platypus (Great Aussie Coin Hunt 1)|4',
    '2019|Q – Quokka (Great Aussie Coin Hunt 1)|4', '2019|R – Royal Flying Doctor Service (Great Aussie Coin Hunt 1)|4',
    '2019|S – Surf Life Saving (Great Aussie Coin Hunt 1)|4', '2019|T – Thongs (Great Aussie Coin Hunt 1)|4',
    '2019|U – Ute (Great Aussie Coin Hunt 1)|4', '2019|V – Vegemite (Great Aussie Coin Hunt 1)|4',
    '2019|W – Weet-Bix (Great Aussie Coin Hunt 1)|4', '2019|X – Xantippe (Great Aussie Coin Hunt 1)|4',
    '2019|Y – Yowie (Great Aussie Coin Hunt 1)|4', '2019|Z – Zooper Dooper (Great Aussie Coin Hunt 1)|4',
    '2021|A – Akubra (Great Aussie Coin Hunt 2)|4', '2021|B – BBQ (Great Aussie Coin Hunt 2)|4',
    '2021|C – Cherry Ripe (Great Aussie Coin Hunt 2)|4', '2021|D – Dingo (Great Aussie Coin Hunt 2)|4',
    '2021|E – Emu (Great Aussie Coin Hunt 2)|4', '2021|F – Flies (Great Aussie Coin Hunt 2)|4',
    '2021|G – Great Barrier Reef (Great Aussie Coin Hunt 2)|4', '2021|H – Home and Away (Great Aussie Coin Hunt 2)|4',
    '2021|I – Ironbark (Great Aussie Coin Hunt 2)|4', '2021|J – Jolly Swagman (Great Aussie Coin Hunt 2)|4',
    '2021|K – Koala (Great Aussie Coin Hunt 2)|4', '2021|L – Lyrebird (Great Aussie Coin Hunt 2)|4',
    '2021|M – Milo (Great Aussie Coin Hunt 2)|4', '2021|N – Nobby\'s Nuts (Great Aussie Coin Hunt 2)|4',
    '2021|O – Opera House (Great Aussie Coin Hunt 2)|4', '2021|P – Pavlova (Great Aussie Coin Hunt 2)|4',
    '2021|Q – Queen Victoria Market (Great Aussie Coin Hunt 2)|4', '2021|R – Redback Spider (Great Aussie Coin Hunt 2)|4',
    '2021|S – Sydney Harbour Bridge (Great Aussie Coin Hunt 2)|4', '2021|T – Tim Tam (Great Aussie Coin Hunt 2)|4',
    '2021|U – Ulysses Butterfly (Great Aussie Coin Hunt 2)|4', '2021|V – Victa Lawnmower (Great Aussie Coin Hunt 2)|4',
    '2021|W – Witchetty Grub (Great Aussie Coin Hunt 2)|4', '2021|X – Xanthorrhoea (Great Aussie Coin Hunt 2)|4',
    '2021|Y – Yabby (Great Aussie Coin Hunt 2)|4', '2021|Z – Zinc Sunscreen (Great Aussie Coin Hunt 2)|4',
    '2022|A – Aussie, Aussie, Aussie (Great Aussie Coin Hunt 3)|4', '2022|B – Bushrangers (Great Aussie Coin Hunt 3)|4',
    '2022|C – Cockatoo (Great Aussie Coin Hunt 3)|4', '2022|D – Darrell Lea (Great Aussie Coin Hunt 3)|4',
    '2022|E – Echidna (Great Aussie Coin Hunt 3)|4', '2022|F – Farmers (Great Aussie Coin Hunt 3)|4',
    '2022|G – Great Ocean Road (Great Aussie Coin Hunt 3)|4', '2022|H – Hooroo (Great Aussie Coin Hunt 3)|4',
    '2022|I – Irukandji Jellyfish (Great Aussie Coin Hunt 3)|4', '2022|J – Jumbuck (Great Aussie Coin Hunt 3)|4',
    '2022|K – Kelpie (Great Aussie Coin Hunt 3)|4', '2022|L – Luna Park Melbourne (Great Aussie Coin Hunt 3)|4',
    '2022|M – Magpie (Great Aussie Coin Hunt 3)|4', '2022|N – Nullarbor Plain (Great Aussie Coin Hunt 3)|4',
    '2022|O – Opal (Great Aussie Coin Hunt 3)|4', '2022|P – Pinnacles (Great Aussie Coin Hunt 3)|4',
    '2022|Q – Quoll (Great Aussie Coin Hunt 3)|4', '2022|R – R.M. Williams (Great Aussie Coin Hunt 3)|4',
    '2022|S – Surfing (Great Aussie Coin Hunt 3)|4', '2022|T – Tasmanian Devil (Great Aussie Coin Hunt 3)|4',
    '2022|U – Undara Lava Caves (Great Aussie Coin Hunt 3)|4', '2022|V – Vanilla Slice (Great Aussie Coin Hunt 3)|4',
    '2022|W – Wattle (Great Aussie Coin Hunt 3)|4', '2022|X – Crux (Great Aussie Coin Hunt 3)|4',
    '2022|Y – Yarra Valley (Great Aussie Coin Hunt 3)|4', '2022|Z – Zebra Finch (Great Aussie Coin Hunt 3)|4',
    '2023|The Big Banana (Aussie Big Things)|4', '2023|Big Blue Heeler (Aussie Big Things)|4',
    '2023|The Big Jumping Croc (Aussie Big Things)|4', '2023|Giant Koala (Aussie Big Things)|4',
    '2023|The Big Lobster (Aussie Big Things)|4', '2023|Giant Murray Cod (Aussie Big Things)|4',
    '2023|The Big Pineapple (Aussie Big Things)|4', '2023|Giant Ram (Aussie Big Things)|4',
    '2023|The Big Swoop (Aussie Big Things)|4', '2023|The Tasmanian Devil (Aussie Big Things)|4'
  ), 4);
  const skip2d = new Set('1991 1993'.split(' ').map(Number));
  for (let y = 1988; y <= 2026; y++) {
    if (!skip2d.has(y)) add({ key: 'AU_DEC_2D_' + y, system: 'Decimal', denomination: '$2', year: y, label: y + ' $2', defaultPriceAud: 3 });
  }
  addCommBatch('$2', Array.of(
    '2012|Remembrance Day (Gold / Uncoloured Poppy)|12', '2012|Remembrance Day (Red Poppy)|45',
    '2013|60th Anniversary of Queen Elizabeth II\'s Coronation|35', '2014|Remembrance Day|12',
    '2015|Lest We Forget – ANZAC Cove|10', '2015|Remembrance Day – In Flanders Fields|15',
    '2016|50th Anniversary of Decimal Currency|6', '2016|Rio Olympic Games – Blue Ring|8',
    '2016|Rio Olympic Games – Black Ring|8', '2016|Rio Olympic Games – Red Ring|8',
    '2016|Rio Olympic Games – Yellow Ring|8', '2016|Rio Olympic Games – Green Ring|8',
    '2016|Rio Paralympic Games|8', '2017|Lest We Forget – Napier Waller\'s Mosaic|8',
    '2017|Remembrance Day – Rosemary|8', '2017|Possum Magic – Happy Hush|8',
    '2017|Possum Magic – Invisible Hush|8', '2017|Possum Magic – Purple Vegemite Hush|8',
    '2018|Gold Coast Commonwealth Games – Blue|7', '2018|Gold Coast Commonwealth Games – Green|7',
    '2018|Gold Coast Commonwealth Games – Red|7', '2018|Lest We Forget – Eternal Flame|8',
    '2018|Invictus Games Sydney|7', '2018|Centenary of Armistice|7',
    '2019|Mr Squiggle – Mr Squiggle and Friends|7', '2019|Mr Squiggle – Bill Steamshovel|7',
    '2019|Mr Squiggle – Gus the Snail|7', '2019|Mr Squiggle – Blackboard|7',
    '2019|100 Years of Repatriation|7', '2019|30th Anniversary of National Police Remembrance Day|7',
    '2019|Australian Wallabies Rugby|7', '2020|ICC Women\'s T20 World Cup|6',
    '2020|75th Anniversary of the End of World War II|7', '2020|Australia\'s Firefighters|7',
    '2020|Tokyo Olympic Games – Resilience|7', '2020|Tokyo Olympic Games – Passion|7',
    '2020|Tokyo Olympic Games – Courage|7', '2020|Tokyo Olympic Games – Striving|7',
    '2020|Tokyo Olympic Games – Dedication|7', '2020|Tokyo Paralympic Games – Set To Soar|7',
    '2021|Indigenous Military Service|7', '2021|Australian Ambulance Services|7',
    '2021|50th Anniversary of the Aboriginal Flag|7', '2021|The Wiggles – Captain Feathersword|7',
    '2021|The Wiggles – Dorothy the Dinosaur|7', '2021|The Wiggles – Wags the Dog|7',
    '2021|The Wiggles – Henry the Octopus|7', '2022|Frontline Workers|6',
    '2022|Honey Bee|7', '2022|75th Anniversary of Australian Peacekeeping|7',
    '2022|Birmingham Commonwealth Games – \'A\'|7', '2022|Birmingham Commonwealth Games – \'U\'|7',
    '2022|Birmingham Commonwealth Games – \'S\'|7', '2022|FIFA World Cup – Socceroos|7',
    '2023|Vegemite Centenary – Yellow|7', '2023|Vegemite Centenary – Black|7',
    '2023|Vegemite Centenary – Red|7', '2023|FIFA Women\'s World Cup – Matildas (Light Green)|7',
    '2023|FIFA Women\'s World Cup – Matildas (Dark Green)|7', '2023|FIFA Women\'s World Cup – Matildas (Yellow)|7',
    '2024|Animals in Remembrance|8', '2024|NRL|7', '2024|NRLW|7',
    '2024|Paris Olympic Games – Community|7', '2024|Paris Olympic Games – Olympism|7',
    '2024|Paris Olympic Games – Allez Aus|7', '2024|Paris Paralympic Games – Team|7',
    '2025|Australian Open – Men\'s Tennis|7', '2025|Australian Open – Women\'s Tennis|7',
    '2025|Australian Women\'s Weekly Children\'s Birthday Cake|8', '2025|80 Years On – Remembering World War II|7',
    '2025|30th Anniversary of the Torres Strait Islander Flag|7', '2025|Australian Wallabies Rugby (Primary)|7',
    '2025|Australian Wallabies Rugby (Alternate)|7', '2025|Australian Wallaroos Rugby (Primary)|7',
    '2025|Australian Wallaroos Rugby (Alternate)|7', '2026|Matildas|7',
    '2026|Lest We Forget – Dawn Service|7', '2026|We Will Remember Them – The Last Post|7',
    '2026|Bingo and Bluey – Coloured Bluey|9', '2026|Bingo and Bluey – Coloured Bingo|9',
    '2026|Bingo and Bluey – Camping|8', '2026|Bingo and Bluey – Rain|8',
    '2026|Bingo and Bluey – Granny Mobile|8', '2026|Bingo and Bluey – Baby Race|8',
    '2026|Bingo and Bluey – Sleepytime|8',
    '2026|XXIII Commonwealth Games Glasgow – Artistic Gymnast|7',
    '2026|XXIII Commonwealth Games Glasgow – Athletics Competitor|7',
    '2026|XXIII Commonwealth Games Glasgow – Wheelchair Basketball|7',
    '2026|Bright Ideas|7', '2026|Our Animals, Our Country|7',
    '2019|Remembrance Day (Gold / Uncoloured Poppy – 2019 Issue)|10',
    '2019|Remembrance Day (Red Poppy – 2019 Issue)|25',
    '2019|60th Anniversary of Queen Elizabeth II\'s Coronation (2019 Issue)|20',
    '2019|Remembrance Day Peace Dove (2019 Issue)|12',
    '2019|Lest We Forget – ANZAC Cove (2019 Issue)|10',
    '2019|Remembrance Day – In Flanders Fields (2019 Issue)|12',
    '2019|50th Anniversary of Decimal Currency (2019 Issue)|10',
    '2019|Lest We Forget – Napier Waller\'s Mosaic (2019 Issue)|10',
    '2019|Remembrance Day – Rosemary (2019 Issue)|10',
    '2019|Lest We Forget – Eternal Flame (2019 Issue)|10'
  ), 7);

  for (let y = 1966; y <= 2026; y++) {
    if (y !== 1967 && y !== 1968) {
      add({ key: 'AU_UNC_SET_' + y, system: 'Uncirculated', denomination: 'Set', year: y, label: y + ' Six-Coin Uncirculated Year Set', shortLabel: y + ' UNC Set', entryType: 'uncirculated', isDistinctDesign: true, defaultPriceAud: y <= 1975 ? 45 : y >= 2020 ? 35 : 28 });
      add({ key: 'AU_PRF_SET_' + y, system: 'Proof', denomination: 'Set', year: y, label: y + ' Six-Coin Proof Year Set', shortLabel: y + ' Proof Set', entryType: 'proof', isDistinctDesign: true, defaultPriceAud: y === 1966 ? 190 : y >= 2020 ? 120 : 65 });
    }
  }

  const babyUncYears = '1995 2000 2005 2010 2015 2016 2020 2024 2025 2026'.split(' ').map(Number);
  for (const by of babyUncYears) {
    add({ key: 'AU_UNC_BABY_' + by, system: 'Uncirculated', denomination: 'Set', year: by, label: by + ' Baby Uncirculated Coin Set', shortLabel: by + ' Baby UNC', entryType: 'uncirculated', isDistinctDesign: true, defaultPriceAud: 55 });
  }
  const babyPrfYears = '2010 2015 2016 2020 2024 2025 2026'.split(' ').map(Number);
  for (const by of babyPrfYears) {
    add({ key: 'AU_PRF_BABY_' + by, system: 'Proof', denomination: 'Set', year: by, label: by + ' Baby Proof Coin Set', shortLabel: by + ' Baby Proof', entryType: 'proof', isDistinctDesign: true, defaultPriceAud: 135 });
  }
  const ncltReleases = Array.of(
    'Uncirculated|Set|2021|2021 Great Aussie Coin Hunt 2 Uncirculated Folder Set (26 x $1)|75|Multi-Coin Set',
    'Uncirculated|Set|2022|2022 Great Aussie Coin Hunt 3 Uncirculated Folder Set (26 x $1)|75|Multi-Coin Set',
    'Uncirculated|Set|2023|2023 Aussie Big Things Uncirculated Folder Set (10 x $1)|38|Multi-Coin Set',
    'Uncirculated|$5|1988|1988 Opening of Parliament House $5|10|Aluminium-Bronze',
    'Uncirculated|$5|1990|1990 75th Anniversary of ANZAC $5|12|Aluminium-Bronze',
    'Uncirculated|$5|1992|1992 International Year of Space $5|12|Aluminium-Bronze',
    'Uncirculated|$5|1994|1994 Centenary of Women\'s Enfranchisement $5|12|Bi-Metal (Aluminium-Bronze / Cupro-Nickel)',
    'Uncirculated|$5|1996|1996 Sir Donald Bradman $5|15|Bi-Metal (Aluminium-Bronze / Cupro-Nickel)',
    'Uncirculated|$5|1998|1998 Royal Flying Doctor Service $5|14|Aluminium-Bronze',
    'Uncirculated|$5|2000|2000 Phar Lap Bi-Metal $5|15|Bi-Metal (Aluminium-Bronze / Cupro-Nickel)',
    'Uncirculated|$5|2001|2001 Sir Donald Bradman Federation Tribute $5|15|Bi-Metal (Aluminium-Bronze / Cupro-Nickel)',
    'Uncirculated|$5|2002|2002 Battle of Sunda Strait HMAS Perth $5|15|Aluminium-Bronze',
    'Uncirculated|$5|2002|2002 Battle of Sunda Strait USS Houston $5|15|Aluminium-Bronze',
    'Uncirculated|$5|2003|2003 Rugby World Cup $5|15|Aluminium-Bronze',
    'Uncirculated|$5|2004|2004 150 Years of Steam Railways $5|15|Aluminium-Bronze',
    'Uncirculated|$5|2004|2004 Bicentenary of Tasmania H Mintmark $5|15|Aluminium-Bronze',
    'Uncirculated|$5|2004|2004 Sydney to Athens Olympic Heritage $5|15|Aluminium-Bronze',
    'Uncirculated|$5|2005|2005 Australian Open Tennis Centenary $5|14|Aluminium-Bronze',
    'Uncirculated|$5|2006|2006 400th Anniversary of Dutch Voyages Duyfken $5|14|Aluminium-Bronze',
    'Uncirculated|$5|2006|2006 XVIII Commonwealth Games Queen\'s Baton Relay $5|14|Aluminium-Bronze',
    'Uncirculated|$5|2006|2006 XVIII Commonwealth Games Sporting Spirit $5|14|Aluminium-Bronze',
    'Uncirculated|$5|2007|2007 Centenary of Surf Life Saving $5|14|Aluminium-Bronze',
    'Uncirculated|$5|2008|2008 Centenary of Sir Donald Bradman\'s Birth $5|15|Aluminium-Bronze',
    'Uncirculated|$5|2011|2011 Remembrance Day Red Poppy Coloured $5|25|Aluminium-Bronze',
    'Uncirculated|$5|2011|2011 Royal Visit of Queen Elizabeth II $5|15|Aluminium-Bronze',
    'Uncirculated|$5|2023|2023 Australian World Heritage Coloured $5|18|Aluminium-Bronze',
    'Uncirculated|$2|2012|2012 Remembrance Day Red Poppy $2 C Mintmark (Carded)|140|Aluminium-Bronze',
    'Uncirculated|$2|2013|2013 Coronation Purple Stripe $2 C Mintmark (Carded)|95|Aluminium-Bronze',
    'Uncirculated|$2|2014|2014 Remembrance Day Green Dove $2 C Mintmark (Carded)|45|Aluminium-Bronze',
    'Uncirculated|$2|2015|2015 Red Flanders Fields $2 C Mintmark (Carded)|65|Aluminium-Bronze',
    'Uncirculated|$2|2016|2016 Rio Olympic Team $2 C Mintmark (Carded)|30|Aluminium-Bronze',
    'Uncirculated|$2|2021|2021 Aboriginal Flag 50th Anniversary $2 C Mintmark (Carded)|28|Aluminium-Bronze',
    'Uncirculated|$2|2022|2022 Honey Bee $2 C Mintmark (Carded)|28|Aluminium-Bronze',
    'Uncirculated|$2|2023|2023 Vegemite Centenary $2 C Mintmark (Carded)|25|Aluminium-Bronze',
    'Uncirculated|$2|2024|2024 Animals in Remembrance $2 C Mintmark (Carded)|22|Aluminium-Bronze',
    'Uncirculated|$1|1992|1992 Barcelona Olympic $1 (Carded)|15|Aluminium-Bronze',
    'Uncirculated|$1|1995|1995 Waltzing Matilda $1 C Mintmark (Carded)|14|Aluminium-Bronze',
    'Uncirculated|$1|1998|1998 Howard Florey $1 C Mintmark (Carded)|12|Aluminium-Bronze',
    'Uncirculated|$1|2000|2000 HMAS Sydney II $1 C Mintmark (Carded)|15|Aluminium-Bronze',
    'Uncirculated|$1|2003|2003 Vietnam Veterans $1 (Carded)|12|Aluminium-Bronze',
    'Uncirculated|$1|2004|2004 Eureka Stockade 150th Anniversary $1 C Mintmark (Carded)|14|Aluminium-Bronze',
    'Uncirculated|$1|2013|2013 Black Caviar $1 C Mintmark (Carded)|18|Aluminium-Bronze',
    'Uncirculated|$1|2020|2020 Tooth Fairy $1 Kit (Carded)|22|Aluminium-Bronze',
    'Uncirculated|$1|2024|2024 Bluey Dollarbucks $1 (Carded)|20|Aluminium-Bronze',
    'Uncirculated|50c|2016|2016 50th Anniversary Round 50c (Carded)|18|Cupro-Nickel',
    'Uncirculated|20c|2020|2020 AC/DC 20c Collector Coin (Carded)|20|Cupro-Nickel',
    'Proof|Set|2001|2001 Centenary of Federation 20-Coin Proof Collection ($1, 50c & 20c)|290|Proof Multi-Coin Set',
    'Proof|Set|2022|2022 The Royal Ladies $25 Fine Silver Proof Coin Set|480|Proof Multi-Coin Set',
    'Proof|Set|2016|2016 Fine Silver Proof Year Set – 50th Anniversary of Decimal Currency|340|Proof Multi-Coin Set',
    'Proof|$25|2017|2017 Centenary of Trans-Australian Railway $25 Silver Proof|160|Silver .999',
    'Proof|$25|2018|2018 Centenary of Armistice $25 Gold Proof|175|Gold .9999',
    'Proof|$25|2019|2019 50th Anniversary of Moon Landing $25 Domed Silver Proof|220|Silver .999',
    'Proof|$25|2020|2020 75th Anniversary of End of WWII $25 Silver Proof|170|Silver .999',
    'Proof|$25|2022|2022 Queen Elizabeth II Platinum Jubilee $25 Silver Proof|185|Silver .999',
    'Proof|$25|2023|2023 Coronation of King Charles III $25 Silver Proof|185|Silver .999',
    'Proof|$20|1995|1995 50th Anniversary of End of WWII $20 Silver Proof|85|Silver .999',
    'Proof|$20|1997|1997 Sydney 2000 Olympic Games Series 1 $20 Silver Proof|80|Silver .999',
    'Proof|$20|1998|1998 Sydney 2000 Olympic Games Series 2 $20 Silver Proof|80|Silver .999',
    'Proof|$20|1999|1999 Sydney 2000 Olympic Games Series 3 $20 Silver Proof|80|Silver .999',
    'Proof|$20|2000|2000 Sydney 2000 Olympic Games Series 4 $20 Silver Proof|80|Silver .999',
    'Proof|$20|2001|2001 Centenary of Federation $20 Silver Proof|85|Silver .999',
    'Proof|$20|2003|2003 Queen Elizabeth II Coronation 50th Anniversary $20 Silver Proof|85|Silver .999',
    'Proof|$20|2006|2006 XVIII Commonwealth Games Melbourne $20 Silver Proof|80|Silver .999',
    'Proof|$20|2008|2008 Centenary of Australian Rugby League $20 Silver Proof|80|Silver .999',
    'Proof|$10|1982|1982 Brisbane Commonwealth Games Silver Proof $10|32|Silver .925',
    'Proof|$10|1985|1985 State Series Victoria Silver Proof $10|32|Silver .925',
    'Proof|$10|1988|1988 Australian Bicentenary First Fleet Silver Proof $10|35|Silver .925',
    'Proof|$10|1989|1989 Birds of Australia Kookaburra Silver Proof $10|35|Silver .925',
    'Proof|$10|1995|1995 Endangered Species Numbat Silver Proof $10|38|Silver .925',
    'Proof|$10|1999|1999 Millennium Past Series Silver Proof $10|40|Silver .925',
    'Proof|$5|1988|1988 Opening of Parliament House Proof $5|35|Aluminium-Bronze',
    'Proof|$5|1990|1990 75th Anniversary of ANZAC Proof $5|38|Aluminium-Bronze',
    'Proof|$5|1996|1996 Sir Donald Bradman Bi-Metal Proof $5|45|Bi-Metal (Aluminium-Bronze / Cupro-Nickel)',
    'Proof|$5|2000|2000 Phar Lap Bi-Metal Proof $5|45|Bi-Metal (Aluminium-Bronze / Cupro-Nickel)',
    'Proof|$5|2011|2011 Remembrance Day Red Poppy Silver Proof $5|95|Silver .999',
    'Proof|$5|2014|2014 Centenary of ANZAC Triangular Silver Proof $5|90|Silver .999',
    'Proof|$5|2015|2015 Australian Bravery Gold-Plated Silver Proof $5|95|Silver .999 (Gold-Plated)',
    'Proof|$5|2015|2015 Australian Lighthouses Silver Proof $5|85|Silver .999',
    'Proof|$5|2016|2016 Lest We Forget Triangular Silver Proof $5|90|Silver .999',
    'Proof|$5|2021|2021 Southern Sky Crux Domed Silver Proof $5|110|Silver .999',
    'Proof|$5|2023|2023 FIFA Women\'s World Cup 0.5g Gold Proof $5|95|Gold .9999',
    'Proof|$5|2023|2023 Mini Money Emu 0.5g Gold Proof $5|95|Gold .9999',
    'Proof|$2|2012|2012 Remembrance Day Red Poppy C Mintmark Proof $2|165|Aluminium-Bronze',
    'Proof|$2|2013|2013 Queen Elizabeth II Coronation Purple Stripe C Mintmark Proof $2|120|Aluminium-Bronze',
    'Proof|$1|1984|1984 First $1 Silver Proof (Cased)|30|Silver .925',
    'Proof|$1|1993|1993 Kangaroo at Sunset Silver Proof $1 (Cased)|55|Silver .999',
    'Proof|50c|1966|1966 Round 50c Silver Proof (Cased)|85|Silver .800',
    'Proof|50c|1970|1970 Captain Cook 50c Proof (Cased)|25|Cupro-Nickel'
  );
  ncltReleases.forEach((line, idx) => {
    const parts = line.split('|');
    const sys = parts.at(0);
    const denom = parts.at(1);
    const yr = parts.at(2);
    const rawTitle = parts.at(3);
    const price = parts.at(4);
    const comp = parts.at(5) || '';
    let cleanLabel = rawTitle;
    if (denom !== 'Set') {
      const escDenom = denom.replace('$', '\\$');
      const stripped = rawTitle
        .replace(new RegExp('^' + yr + '\\s*', 'i'), '')
        .replace(new RegExp('\\b' + escDenom + '\\b', 'ig'), '')
        .replace(/\s+/g, ' ')
        .trim();
      cleanLabel = yr + ' ' + denom + ' ' + stripped;
    }
    const slug = cleanLabel.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 24) + '_' + idx;
    add({ key: 'AU_' + (sys === 'Proof' ? 'PRF' : 'UNC') + '_' + denom.replace('$', 'D').toUpperCase() + '_' + yr + '_' + slug, system: sys, denomination: denom, year: Number(yr), label: cleanLabel, shortLabel: cleanLabel, composition: comp, entryType: sys.toLowerCase(), isDistinctDesign: true, defaultPriceAud: Number(price) });
  });

  const sydneySports = '01 Aquatics,02 Athletics,03 Boxing,04 Canoe/Kayak,05 Hockey,06 Fencing,07 Badminton,08 Triathlon,09 Archery,10 Rowing,11 Judo,12 Handball,13 Gymnastics,14 Taekwondo,15 Basketball,16 Softball,17 Sailing,18 Volleyball,19 Modern Pentathlon,20 Football,21 Weightlifting,22 Tennis,23 Table Tennis,24 Shooting,25 Cycling,26 Equestrian,27 Baseball,28 Wrestling'.split(',');
  sydneySports.forEach((sp, idx) => {
    add({ key: 'AU_UNC_D5_2000_SYD_' + (idx + 1), system: 'Uncirculated', denomination: '$5', year: 2000, label: '2000 Sydney Olympic Games #' + sp + ' $5', shortLabel: 'Syd 2000 #' + sp, entryType: 'uncirculated', isDistinctDesign: true, defaultPriceAud: 12 });
  });
  const skipPre = {
    Halfpenny: new Set('1937 1940 1941 1950 1956 1957 1958'.split(' ').map(Number)),
    Penny: new Set('1937 1945 1954'.split(' ').map(Number)),
    Threepence: new Set('1913 1929 1930 1931 1932 1933 1937 1945 1946'.split(' ').map(Number)),
    Sixpence: new Set('1913 1915 1929 1930 1931 1932 1933 1937 1947 1949'.split(' ').map(Number)),
    Shilling: new Set('1919 1923 1929 1930 1932 1937 1945 1947 1949 1951'.split(' ').map(Number)),
    Florin: new Set('1920 1929 1930 1937 1948 1949 1950 1955'.split(' ').map(Number))
  };
  const preRanges = Array.of(
    { denom: 'Halfpenny', start: 1911, end: 1964, price: 3 },
    { denom: 'Penny', start: 1911, end: 1964, price: 3 },
    { denom: 'Threepence', start: 1910, end: 1964, price: 4 },
    { denom: 'Sixpence', start: 1910, end: 1963, price: 5 },
    { denom: 'Shilling', start: 1910, end: 1963, price: 8 },
    { denom: 'Florin', start: 1910, end: 1963, price: 14 }
  );
  const preCommem = {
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
        key: 'AU_PRE_' + r.denom.toUpperCase() + '_' + y, system: 'PreDecimal', denomination: r.denom, year: y,
        label: comm || (y + ' ' + r.denom), shortLabel: comm || (y + ' ' + r.denom),
        entryType: comm ? 'commemorative' : (keyPrice ? 'mintmark' : 'standard'),
        isDistinctDesign: Boolean(comm), defaultPriceAud: keyPrice || r.price
      });
    }
  }

  const preExtra = Array.of(
    { denomination: 'Halfpenny', year: 1916, mintmark: 'Calcutta (I)', label: '1916 Halfpenny Mule (1/4 Anna Obverse)', shortLabel: '1916 Mule', entryType: 'error', isDistinctDesign: true, defaultPriceAud: 3500 },
    { denomination: 'Halfpenny', year: 1942, mintmark: 'Bombay (I)', label: '1942 (I) Bombay Mint Halfpenny', entryType: 'mintmark', isDistinctDesign: false, defaultPriceAud: 6 },
    { denomination: 'Penny', year: 1920, mintmark: 'Sydney', label: '1920 Sydney Mint Penny', entryType: 'mintmark', isDistinctDesign: false, defaultPriceAud: 14 },
    { denomination: 'Penny', year: 1933, mintmark: 'Melbourne', label: '1933/2 Overdate Penny Error', shortLabel: '1933/2 Overdate', entryType: 'error', isDistinctDesign: false, defaultPriceAud: 95 },
    { denomination: 'Penny', year: 1942, mintmark: 'Perth (Y.)', label: '1942 (Y.) Perth Mint Penny', entryType: 'mintmark', isDistinctDesign: false, defaultPriceAud: 5 },
    { denomination: 'Threepence', year: 1922, mintmark: 'Melbourne', label: '1922/1 Overdate Threepence Error', shortLabel: '1922/1 Overdate', entryType: 'error', isDistinctDesign: false, defaultPriceAud: 2200 },
    { denomination: 'Threepence', year: 1942, mintmark: 'Denver (D)', label: '1942 (D) Denver Mint Threepence', entryType: 'mintmark', isDistinctDesign: false, defaultPriceAud: 8 },
    { denomination: 'Sixpence', year: 1942, mintmark: 'Denver (D)', label: '1942 (D) Denver Mint Sixpence', entryType: 'mintmark', isDistinctDesign: false, defaultPriceAud: 10 },
    { denomination: 'Crown', year: 1937, mintmark: 'Melbourne', label: '1937 George VI Coronation Crown', shortLabel: '1937 Crown', entryType: 'standard', isDistinctDesign: false, defaultPriceAud: 65 },
    { denomination: 'Crown', year: 1938, mintmark: 'Melbourne', label: '1938 Key Date Crown', shortLabel: '1938 Key Crown', entryType: 'mintmark', isDistinctDesign: false, defaultPriceAud: 260 }
  );
  const hsMints = Array.of(
    { y: 1901, m: 'Sydney (S)', p: 650 }, { y: 1901, m: 'Melbourne (M)', p: 650 }, { y: 1901, m: 'Perth (P)', p: 720 },
    { y: 1902, m: 'Sydney (S)', p: 620 }, { y: 1903, m: 'Sydney (S)', p: 640 }, { y: 1904, m: 'Perth (P)', p: 680 },
    { y: 1906, m: 'Sydney (S)', p: 620 }, { y: 1906, m: 'Melbourne (M)', p: 620 }, { y: 1907, m: 'Melbourne (M)', p: 620 },
    { y: 1908, m: 'Sydney (S)', p: 620 }, { y: 1908, m: 'Melbourne (M)', p: 620 }, { y: 1908, m: 'Perth (P)', p: 680 },
    { y: 1909, m: 'Melbourne (M)', p: 620 }, { y: 1909, m: 'Perth (P)', p: 680 }, { y: 1910, m: 'Sydney (S)', p: 620 },
    { y: 1911, m: 'Sydney (S)', p: 600 }, { y: 1911, m: 'Perth (P)', p: 640 }, { y: 1912, m: 'Sydney (S)', p: 600 },
    { y: 1914, m: 'Sydney (S)', p: 600 }, { y: 1915, m: 'Sydney (S)', p: 600 }, { y: 1915, m: 'Melbourne (M)', p: 600 },
    { y: 1915, m: 'Perth (P)', p: 650 }, { y: 1916, m: 'Sydney (S)', p: 620 }, { y: 1918, m: 'Perth (P)', p: 780 }
  );
  for (const hs of hsMints) {
    const code = hs.m.slice(hs.m.indexOf('(') + 1, hs.m.indexOf(')'));
    preExtra.push({ denomination: 'Half Sovereign', year: hs.y, mintmark: hs.m, label: hs.y + '-' + code + ' Australian Gold Half Sovereign', shortLabel: hs.y + '-' + code + ' Half Sov', entryType: 'mintmark', isDistinctDesign: false, defaultPriceAud: hs.p });
  }

  const skipMelb = new Set('1927 1928'.split(' ').map(Number));
  for (let y = 1901; y <= 1931; y++) {
    const mints = new Array();
    if (y <= 1926) mints.push('Sydney (S)');
    if (y <= 1931 && !skipMelb.has(y)) mints.push('Melbourne (M)');
    if (y <= 1931) mints.push('Perth (P)');
    for (const m of mints) {
      const code = m.slice(m.indexOf('(') + 1, m.indexOf(')'));
      const isKey = (y === 1920 && code === 'S') || (y === 1929 && code === 'M') || (y === 1930 && code === 'M') || (y === 1930 && code === 'P') || (y === 1931 && code === 'P');
      preExtra.push({ denomination: 'Sovereign', year: y, mintmark: m, label: y + '-' + code + ' Australian Gold Sovereign', shortLabel: y + '-' + code + ' Sovereign', entryType: 'mintmark', isDistinctDesign: false, defaultPriceAud: isKey ? 2800 : 1150 });
    }
  }

  for (const p of preExtra) {
    add({ key: 'AU_PRE_' + p.denomination.toUpperCase().replace(/\s+/g, '') + '_' + p.year + '_' + p.mintmark.toUpperCase().replace(/[^A-Z0-9]/g, ''), system: 'PreDecimal', ...p });
  }

  return entries;
}

const AU_CATALOG = buildStarterAuCatalogArray();
const AU_CATALOG_MAP = Object.fromEntries(AU_CATALOG.map((e) => Array.of(e.key, e)));
