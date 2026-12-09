// 把新采集的197首红心数(_fav_new.jsonl)合并进 js/data.js 的 TRACK_REAL
const fs = require('fs');
const dataPath = 'js/data.js';
let txt = fs.readFileSync(dataPath, 'utf8');

// 1. 读取采集结果（仅取成功的 neteaseFav）
const fav = {};
const lines = fs.readFileSync('tools/_fav_new.jsonl', 'utf8').split('\n').filter(Boolean);
for (const line of lines) {
  try {
    const r = JSON.parse(line);
    if (r.ncmId && r.neteaseFav) fav[String(r.ncmId)] = r.neteaseFav;
  } catch (e) {}
}
console.log('采集成功红心数条数:', Object.keys(fav).length);

// 2. 定位并解析 TRACK_REAL 块
const start = txt.indexOf('const TRACK_REAL = {');
const braceStart = txt.indexOf('{', start);
let depth = 0, end = -1;
for (let i = braceStart; i < txt.length; i++) {
  if (txt[i] === '{') depth++;
  else if (txt[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
}
if (end < 0) throw new Error('TRACK_REAL block not found');
const block = txt.slice(braceStart, end + 1);
const TR = JSON.parse(block);

// 3. 更新 neteaseFav
let updated = 0, notFound = 0;
for (const [nid, favVal] of Object.entries(fav)) {
  if (TR[nid]) {
    if (TR[nid].neteaseFav == null) updated++;
    TR[nid].neteaseFav = favVal;
  } else {
    notFound++;
  }
}
console.log('已更新 neteaseFav:', updated, '| 未找到对应曲目:', notFound);

// 4. 重新序列化写回（保持2空格缩进，与现有格式一致）
const newBlock = JSON.stringify(TR, null, 2);
txt = txt.slice(0, braceStart) + newBlock + txt.slice(end + 1);
fs.writeFileSync(dataPath, txt);
console.log('写回完成, TRACK_REAL keys:', Object.keys(TR).length);

// 5. 统计剩余缺失
let stillNull = Object.values(TR).filter(t => t.neteaseFav == null).length;
console.log('TRACK_REAL 仍缺 neteaseFav:', stillNull);
