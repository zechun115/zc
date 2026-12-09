# -*- coding: utf-8 -*-
"""
对首轮采集失败的曲目定向重试。
改进点：
 1. 多个搜索词（中文名 / 完整中英名 / 纯英文名）
 2. 点进建议后遍历所有结果行(JS_ROWS)与卡片(JS_CARDS)，逐条双击校验 playedId==ncmId
 3. 命中后读迷你播放条红心数
输出续写 tools/_fav_new.jsonl（覆盖同 ncmId 的失败记录）
"""
import sys; sys.path.insert(0, 'tools')
import json, os, time
import crawl_nc_fav as base

OUT = r'tools\_fav_new.jsonl'
HEARTBEAT = r'tools\_fav_retry_heartbeat.json'


def search_terms(name):
    """生成候选搜索词：中文部分 -> 完整中英 -> 英文部分"""
    zh = base.zh_part(name) or name
    terms = [zh]
    # 英文部分（取 >=4 字母的连续段）
    import re
    en = ' '.join(w for w in re.findall(r'[A-Za-z][A-Za-z\'\-]{3,}', name))
    full = name.strip()
    if full != zh:
        terms.append(full)
    if en and en not in terms:
        terms.append(en)
    return terms


def try_all_candidates(cdp, name, nid, played_before):
    """遍历当前结果页所有可播放行/卡片，双击校验 playedId==ncmId"""
    for js in (base.JS_ROWS, base.JS_CARDS):
        rows = cdp.ev(js) or []
        # 不按打分过滤，全部尝试（优先中文名靠前的）
        for r in rows[:12]:
            try:
                cdp.dblclick(r['x'], r['y'])
            except Exception:
                continue
            t0 = time.time()
            while time.time() - t0 < 5:
                pid = cdp.ev(base.JS_PLAYED_ID)
                if pid and pid != played_before:
                    if pid == str(nid):
                        time.sleep(0.8)
                        return pid
                    break  # 播了别的歌，试下一个
                time.sleep(0.3)
    return None


def crawl_retry(cdp, name, nid):
    for term in search_terms(name):
        played_before = cdp.ev(base.JS_PLAYED_ID)
        if not cdp.ev(base.JS_TYPE % json.dumps(term)):
            continue
        # 等建议并点击第一条
        sug = None
        t0 = time.time()
        while time.time() - t0 < 6:
            rows = cdp.ev(base.JS_SUGGEST) or []
            if rows:
                sug = rows[0]
                break
            time.sleep(0.35)
        if not sug:
            continue
        try:
            cdp.click(sug['x'], sug['y'])
        except Exception:
            continue
        # 等结果
        time.sleep(1.5)
        t0 = time.time()
        while time.time() - t0 < 3.5:
            if (cdp.ev(base.JS_ROWS) or cdp.ev(base.JS_CARDS)):
                break
            time.sleep(0.4)
        pid = try_all_candidates(cdp, name, nid, played_before)
        if not pid:
            # 尝试"单曲"tab
            tab = cdp.ev(base.JS_SINGLE_TAB)
            if tab:
                try:
                    cdp.click(tab['x'], tab['y'])
                    time.sleep(1.2)
                    pid = try_all_candidates(cdp, name, nid, played_before)
                except Exception:
                    pass
        if pid:
            hv = cdp.ev(base.JS_HEART)
            if not hv or not hv.get('heart'):
                time.sleep(1.0)
                hv = cdp.ev(base.JS_HEART)
            if hv and hv.get('heart'):
                return {'neteaseFav': hv['heart'], 'neteaseCmtLabel': hv.get('cmt', ''),
                        'playedId': pid, 'src': 'client_minibar_retry'}, None, term
    return None, 'no-match-retry', None


def main():
    # 读取所有失败记录
    fails = []
    for line in open(OUT, encoding='utf-8'):
        try:
            r = json.loads(line)
            if not r.get('neteaseFav'):
                fails.append(r)
        except Exception:
            pass
    # 也包含从未采集的剩余曲目（197 - 已写行数）
    targets = json.load(open(r'tools\_fav_targets_197.json', encoding='utf-8'))
    done_ids = set()
    for line in open(OUT, encoding='utf-8'):
        try:
            r = json.loads(line)
            if r.get('neteaseFav'):
                done_ids.add(str(r['ncmId']))
        except Exception:
            pass
    queue_ids = {str(r['ncmId']) for r in fails}
    for t in targets:
        if str(t['ncmId']) not in done_ids and str(t['ncmId']) not in queue_ids:
            fails.append({'ncmId': str(t['ncmId']), 'name': t['name']})
            queue_ids.add(str(t['ncmId']))
    print('待重试/补采:', len(fails), flush=True)

    cdp = base.CDP()
    # 读取已有成功记录，重写 OUT（去掉失败行，再追加重试结果）
    successes = []
    for line in open(OUT, encoding='utf-8'):
        try:
            r = json.loads(line)
            if r.get('neteaseFav'):
                successes.append(r)
        except Exception:
            pass

    for i, fail in enumerate(fails):
        name, nid = fail['name'], str(fail['ncmId'])
        rec, err, term = None, None, None
        for attempt in range(2):
            try:
                rec, err, term = crawl_retry(cdp, name, nid)
            except Exception as e:
                err = 'exc:%r' % e
            if rec:
                break
            time.sleep(1.0)
        out = {'ncmId': nid, 'name': name, 'neteaseFav': rec and rec['neteaseFav'],
               'neteaseCmtLabel': rec and rec.get('neteaseCmtLabel'),
               'playedId': rec and rec.get('playedId'), 'src': rec and rec.get('src'),
               'searchTerm': term, 'err': None if rec else err, 'ts': int(time.time())}
        if rec:
            successes.append(out)
        tag = out['neteaseFav'] if rec else ('FAIL:' + str(err))
        print('[%d/%d] %s -> %s' % (i + 1, len(fails), name[:36], tag), flush=True)
        json.dump({'done': i + 1, 'total': len(fails), 'last': name, 'fav': out['neteaseFav'], 'ts': int(time.time())},
                  open(HEARTBEAT, 'w', encoding='utf-8'), ensure_ascii=False)
        # 每 5 首写一次完整 OUT，防中断丢失
        if (i + 1) % 5 == 0 or i == len(fails) - 1:
            with open(OUT, 'w', encoding='utf-8') as fw:
                for s in successes:
                    fw.write(json.dumps(s, ensure_ascii=False) + '\n')
        time.sleep(0.5)


if __name__ == '__main__':
    main()
