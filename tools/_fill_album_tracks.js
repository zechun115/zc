const fs = require('fs');
const VM = require('vm');

const dataPath = 'js/data.js';
let txt = fs.readFileSync(dataPath, 'utf8');

const newTracks = JSON.parse(fs.readFileSync('tools/_albums_tracks_new.json', 'utf8'));

function esc(s){ return String(s).replace(/\\/g,'\\\\').replace(/"/g,'\\"'); }

// build track literal lines for an album
function trackLines(list){
  return list.map(t => `      {name:"${esc(t.name)}", ncmId:"${t.ncmId}"}`).join(',\n');
}

// albums keyed by neteaseAlbumId -> short label used as key in _albums_tracks_new.json
const byId = {
  '388961122':'珍珠之歌6',
  '398969728':'悯宥慈怜之垠',
  '406082715':'愿逐月华照君明'
};

// For each album: locate `neteaseAlbumId:"<aid>"` line, then the tracks block after it.
for (const [aid, label] of Object.entries(byId)){
  const idMark = `neteaseAlbumId:"${aid}"`;
  const idx = txt.indexOf(idMark);
  if (idx < 0){ console.log('NOT FOUND id', aid); continue; }
  // find tracks: after idx
  const tIdx = txt.indexOf('tracks:', idx);
  if (tIdx < 0){ console.log('no tracks for', aid); continue; }
  const colon = txt.indexOf('[', tIdx);
  // balance brackets starting at colon '['
  let depth = 0, i = colon, end = -1;
  for (; i < txt.length; i++){
    const ch = txt[i];
    if (ch === '[') depth++;
    else if (ch === ']'){ depth--; if (depth === 0){ end = i; break; } }
  }
  if (end < 0){ console.log('no closing ] for', aid); continue; }
  const oldBlock = txt.slice(colon, end+1);
  const newBlock = '[\n' + trackLines(newTracks[label]) + '\n    ]';
  txt = txt.slice(0, colon) + newBlock + txt.slice(end+1);
  console.log('replaced tracks for', label, '(', newTracks[label].length, 'tracks )');
  // update the notice that immediately follows this album (next `notice:"..."`)
  const nIdx = txt.indexOf('notice:"', end+1);
  if (nIdx >= 0){
    const qEnd = txt.indexOf('"', nIdx + 'notice:"'.length);
    if (qEnd >= 0){
      const oldNotice = txt.slice(nIdx, qEnd+1);
      const cnt = newTracks[label].length;
      const newNotice = `notice:"曲目目录已通过网易云官方专辑接口核实（共${cnt}首），逐曲热力指标尚未采集，故热度列诚实留空（—），不估算。点击下方网易云/B站按钮可查看官方专辑页。"`;
      txt = txt.slice(0, nIdx) + newNotice + txt.slice(qEnd+1);
      console.log('  updated notice');
    }
  }
}

fs.writeFileSync(dataPath, txt);
console.log('written', dataPath, 'size', txt.length);
