const fs = require('fs');
const dataPath = 'js/data.js';
let txt = fs.readFileSync(dataPath, 'utf8');

// extract TRACK_REAL JSON object literal and parse it
const marker = 'const TRACK_REAL = ';
const start = txt.indexOf(marker);
if (start < 0) { console.log('TRACK_REAL not found'); process.exit(1); }
let i = txt.indexOf('{', start);
let depth = 0, end = -1;
for (; i < txt.length; i++){
  const ch = txt[i];
  if (ch === '{') depth++;
  else if (ch === '}'){ depth--; if (depth === 0){ end = i; break; } }
}
if (end < 0){ console.log('TRACK_REAL close not found'); process.exit(1); }
const literal = txt.slice(txt.indexOf('{', start), end + 1);
const TR = JSON.parse(literal);
console.log('TRACK_REAL entries before:', Object.keys(TR).length);

const cmt = JSON.parse(fs.readFileSync('tools/_new_cmt.json', 'utf8'));
let added = 0, skipped = 0;
for (const [nid, v] of Object.entries(cmt)){
  if (TR[nid]) { skipped++; continue; }
  if (v === null || v === undefined) { skipped++; continue; }
  TR[nid] = { neteaseCmt: v, biliPlay: null, neteaseFav: null };
  added++;
}
console.log('added', added, 'skipped/existing', skipped);

// reinsert (keep original formatting: 2-space indent)
const newLiteral = JSON.stringify(TR, null, 2)
  // align to original style: keys were quoted already; JSON.stringify keeps quotes
  ;
txt = txt.slice(0, txt.indexOf('{', start)) + newLiteral + txt.slice(end + 1);

fs.writeFileSync(dataPath, txt);
console.log('written, TRACK_REAL entries after:', Object.keys(TR).length);
