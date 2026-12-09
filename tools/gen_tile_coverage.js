// 生成 js/tile-coverage.js：扫描 tiles/<code>/<level>/ 实际存在的瓦片索引范围
// 目的：地图瓦片金字塔在右/下边缘被截断（如 twt672/10/6_*.png 上游即无图），
//      Leaflet 按 bounds 的 ceil 规则会请求这些不存在的瓦片，产生 404。
//      用真实文件范围做白名单，越界直接返回透明像素，不发请求、不报错。
// 用法：node tools/gen_tile_coverage.js  （瓦片集更新后重跑）
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const TILE_ROOT = path.join(ROOT, 'tiles');
const OUT = path.join(ROOT, 'js', 'tile-coverage.js');

const cov = {};
for (const code of fs.readdirSync(TILE_ROOT)) {
  const codeDir = path.join(TILE_ROOT, code);
  if (!fs.statSync(codeDir).isDirectory()) continue;
  const levels = {};
  for (const lv of fs.readdirSync(codeDir)) {
    const lvDir = path.join(codeDir, lv);
    if (!fs.statSync(lvDir).isDirectory()) continue;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, n = 0;
    for (const f of fs.readdirSync(lvDir)) {
      const m = /^(-?\d+)_(-?\d+)\.(png|jpg|jpeg|webp)$/i.exec(f);
      if (!m) continue;
      const x = Number(m[1]), y = Number(m[2]);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      n++;
    }
    if (n) levels[lv] = [minX, maxX, minY, maxY];
  }
  if (Object.keys(levels).length) cov[code] = levels;
}

const body = '// 自动生成，请勿手改：node tools/gen_tile_coverage.js\n' +
  '// 结构：code -> { 原生层级 p : [minX, maxX, minY, maxY] }，来源为 tiles/ 下实际存在的瓦片文件\n' +
  'window.TILE_COVERAGE = ' + JSON.stringify(cov) + ';\n';
fs.writeFileSync(OUT, body, 'utf8');
console.log('written', OUT, (body.length / 1024).toFixed(1) + 'KB');
console.log(JSON.stringify(cov.twt672 || {}));
