#!/bin/bash
# 全站7页无头渲染 + 显示缺口统计
D="C:/Users/haofeng/Documents/新建文件夹"
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
for p in index character character-detail album region story insight; do
  Q=""
  case $p in
    character-detail) Q="?name=%E6%B8%A9%E8%BF%AA";;
    album) Q="?album=983714228";;
    region) Q="?region=mondstadt";;
    story) Q="?track=1455706951";;
  esac
  "$EDGE" --headless=new --disable-gpu --no-sandbox --virtual-time-budget=9000 --dump-dom "file://$D/$p.html$Q" > "$D/tools/_render_$p.html" 2>/dev/null
  echo "$p -> exit $? size $(wc -c < "$D/tools/_render_$p.html" 2>/dev/null)"
done
cd "$D" && node -e '
const fs=require("fs");
for(const p of ["index","character","character-detail","album","region","story","insight"]){
  const h=fs.readFileSync("tools/_render_"+p+".html","utf8");
  const c=s=>(h.match(new RegExp(s,"g"))||[]).length;
  console.log(p.padEnd(16),"undefined",c("undefined"),"NaN",c("NaN"),"Infinity",c("Infinity"),"暂无",c("暂无"),"—",c("—"));
}
'
