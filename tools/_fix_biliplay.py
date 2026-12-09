# -*- coding: utf-8 -*-
"""B站播放量「最后攻坚」：修正 null 与误取非音乐视频的少数记录。

检测规则（仅对已完成的 checkpoint 记录做二次筛选）：
  ① biliPlay 为 null；
  ② 视频标题含攻略 / 动画 / 有声书 / 开图主线等非音乐词；
  ③ 标题只含曲名的一半（中文或英文其一），且既无音乐语境、作者也非 OST 投稿者。
对命中的曲目用「双语全名」等多档关键词重新严格搜索并择优，
结果覆盖写回 _biliplay_verify_log.json 与 tracks_real.json。
"""
import io, os, sys, re, json, time, random
import http.cookiejar, urllib.request, urllib.parse

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REAL = os.path.join(ROOT, 'tools', 'tracks_real.json')
CKPT = os.path.join(ROOT, 'tools', '_biliplay_verify_log.json')

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36')
HDR = {'User-Agent': UA, 'Referer': 'https://search.bilibili.com/',
       'Accept': 'application/json', 'Accept-Language': 'zh-CN,zh;q=0.9'}

NON_MUSIC = ('攻略', '宝箱', '全收集', '一条龙', '神瞳', '领跑', '速刷', '突破材料',
             '副本', '魔神任务', '任务全流程', '全剧情', '剧情流程', '隐藏成就',
             '探索度', '地灵龛', '通关', '配队', '命座', '技能机制', '原石',
             '抽卡', '成就', '任务流程', '解密', '路线', '材料', '开荒',
             '主线', '开图', '畅玩', '有声书', 'audiobook', 'bdrip', '1080p',
             '熊出没', '破刃之剑', 'bwc2024', '考研英语', '背单词', '单词')
CTX = ('原神', 'genshin', 'ost', 'bgm', 'hoyo', '纯音乐', '原声', '试听', '无损',
       'hi-res', '主题曲', '音乐', 'mv', '演奏', '钢琴', '翻弹', '曲谱', '录音棚',
       '印象曲', '交响', '演唱', 'pv', 'ep', 'op', '曲', '歌')
OST_AUTHORS = ('silomia', '洛霞晴云淡白黎', '仰望终章', '我不是标题', '清鸴',
               '呆呆饺子', '至冬皇家交响乐团', '旅行者小谱', 'Neuro音乐',
               '指尖灬旋律丿', 'JLRS-jayfm', '原神', 'HOYO-MiX', '原神官方')


def clean(t):
    t = re.sub('<[^>]+>', '', t or '')
    return (t.replace('&#x27;', "'").replace('&quot;', '"')
             .replace('&amp;', '&').replace('&#39;', "'"))


def norm(s):
    return re.sub(r'[\s·・\-—_｜|【】\[\]（）()「」『』,，.。…!！?？\'"’:;：/\\+]', '', s or '').lower()


def split_name(name):
    m = re.match(r'^([^A-Za-z]*?)\s*([A-Za-z].*)$', name or '')
    if m:
        return m.group(1).strip(' ·-—…'), m.group(2).strip()
    return (name or '').strip(), ''


def opener():
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    try:
        op.open(urllib.request.Request('https://www.bilibili.com/',
                                       headers={'User-Agent': UA}), timeout=15)
        spi = json.load(op.open(urllib.request.Request(
            'https://api.bilibili.com/x/frontend/finger/spi', headers=HDR), timeout=15))
        for k, v in (('buvid3', spi['data']['b_3']), ('buvid4', spi['data']['b_4'])):
            cj.set_cookie(http.cookiejar.Cookie(
                0, k, v, None, False, '.bilibili.com', False, False, '/',
                True, False, None, None, None, None, {}))
    except Exception:
        pass
    return op


def search(op, kw, tries=2):
    q = urllib.parse.quote(kw)
    for url in ('https://api.bilibili.com/x/web-interface/search/all/v2?keyword=' + q,
                'https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=%s&page=1&page_size=20' % q):
        for i in range(tries):
            try:
                d = json.load(op.open(urllib.request.Request(url, headers=HDR), timeout=20))
                if d.get('code') == 0:
                    if 'all/v2' in url:
                        for m in ((d.get('data') or {}).get('result') or []):
                            if m.get('result_type') == 'video':
                                return m.get('data') or []
                        return []
                    return ((d.get('data') or {}).get('result') or [])
                time.sleep(6 + i * 6)
            except Exception:
                time.sleep(4 + i * 4)
    return None


def pick(results, name):
    zh, en = split_name(name)
    zhn, enn, nn = norm(zh), norm(en), norm(name)
    if not results:
        return None
    cands = []
    for rank, v in enumerate(results):
        if not isinstance(v.get('play'), int) or v['play'] <= 0:
            continue
        title = clean(v.get('title'))
        tn = norm(title)
        if any(w in tn for w in NON_MUSIC):
            continue
        ok_zh = len(zhn) >= 2 and zhn in tn
        ok_en = len(enn) >= 6 and enn in tn
        if not (ok_zh or ok_en):
            continue
        ctx = any(c in tn for c in CTX)
        author = v.get('author') or ''
        author_ok = author in OST_AUTHORS
        # 双语齐全，或有音乐语境，或是已知的 OST 投稿者，才认定为该曲目的相关视频
        if not ((ok_zh and ok_en) or ctx or author_ok):
            continue
        score = 0
        if ok_zh:
            score += 3
        if ok_en:
            score += 3
        if ctx:
            score += 2
        if author_ok:
            score += 2
        if author in ('原神', 'HOYO-MiX', '原神官方'):
            score += 3
        if len(tn) <= len(nn) + 8:
            score += 2
        score += max(0, 3 - rank)
        cands.append({'bvid': v.get('bvid'), 'title': title, 'play': v['play'],
                      'author': author, 'score': score})
    if not cands:
        return None
    cands.sort(key=lambda c: (-c['score'], -c['play']))
    return cands[0]


def suspicious(rec):
    if rec.get('biliPlay') is None:
        return True
    t = norm(rec.get('title', ''))
    if any(w in t for w in NON_MUSIC):
        return True
    zh, en = split_name(rec['name'])
    zhn, enn = norm(zh), norm(en)
    ok_zh = len(zhn) >= 2 and zhn in t
    ok_en = len(enn) >= 6 and enn in t
    ctx = any(c in t for c in CTX)
    author_ok = (rec.get('author') or '') in OST_AUTHORS
    if not (ok_zh or ok_en):
        return True
    return not ((ok_zh and ok_en) or ctx or author_ok)


def main():
    real = json.load(io.open(REAL, encoding='utf-8'))
    ck = json.load(io.open(CKPT, encoding='utf-8'))
    by_name = {r['name']: r for r in real}
    todo = [v for v in ck.values() if suspicious(v)]
    print('checkpoint %d 条 | 待攻坚 %d 条' % (len(ck), len(todo)), flush=True)
    for v in todo[:20]:
        print('   %-34s 旧值=%-9s %s' % (v['name'][:34], v.get('biliPlay'), (v.get('title') or 'null')[:46]), flush=True)

    op = opener()
    fixed = 0
    for i, rec in enumerate(todo):
        name = rec['name']
        zh, en = split_name(name)
        kws = []
        if zh and en:
            kws.append(zh + ' ' + en)
        kws += ['原神 ' + zh, zh + ' OST', zh, en, '原神 OST ' + zh]
        kws = [k for k in dict.fromkeys(kws) if k.strip()]
        best, used = None, None
        for kw in kws[:6]:
            res = search(op, kw)
            if res is None:
                continue
            hit = pick(res, name)
            used = kw
            if hit:
                best = hit
                break
            time.sleep(1.0)
        new = {'ncmId': rec['ncmId'], 'name': name, 'kw': used,
               'biliPlay': best['play'] if best else None}
        if best:
            new.update({'bvid': best['bvid'], 'title': best['title'],
                        'author': best['author'], 'tier': 'strict-final-fix',
                        'ts': int(time.time())})
        else:
            new['reason'] = 'no-qualified-video'
        ck[rec['ncmId']] = new
        r = by_name.get(name)
        if r:
            r['biliPlay'] = new['biliPlay']
        if new['biliPlay'] is not None:
            fixed += 1
        print('[%d/%d] %-32s %s -> %s | %s'
              % (i + 1, len(todo), name[:32], rec.get('biliPlay'),
                 new['biliPlay'], (best['title'][:44] if best else 'null')), flush=True)
        time.sleep(1.4 + random.random())

    json.dump(ck, io.open(CKPT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(real, io.open(REAL, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('攻坚完成：修正 %d 条；checkpoint 中 null %d 条；全量 null %d 首'
          % (fixed, sum(1 for v in ck.values() if v.get('biliPlay') is None),
             sum(1 for r in real if r.get('biliPlay') is None)), flush=True)


if __name__ == '__main__':
    main()
