# -*- coding: utf-8 -*-
"""逐张核对 43 张官方专辑的曲目名与 ncmId 是否与网易云官方专辑一致。"""
import json, time, urllib.request

OP = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def get(url):
    req = urllib.request.Request(url, headers={
        'Referer': 'https://music.163.com/', 'User-Agent': 'Mozilla/5.0'})
    with OP.open(req, timeout=25) as r:
        return json.loads(r.read().decode('utf-8'))


def main():
    albums = json.load(open(r'tools\_audit_albums_list.json', encoding='utf-8'))
    report = []
    for i, a in enumerate(albums):
        nid = a['neteaseAlbumId']
        try:
            d = get('https://music.163.com/api/v1/album/%s' % nid)
            songs = d.get('songs') or []
        except Exception as e:
            print('ERR', a['name'], e)
            songs = []
        api = [(s['id'], s['name']) for s in songs]
        data = [(int(t['ncmId']) if t.get('ncmId') else None, t['name']) for t in a['tracks']]
        api_by_name = {}
        for sid, nm in api:
            api_by_name.setdefault(nm, sid)
        data_by_name = {nm: sid for sid, nm in data}
        name_bad = [nm for _, nm in data if nm not in api_by_name]
        id_bad = [(nm, sid, api_by_name[nm]) for sid, nm in data
                  if nm in api_by_name and sid != api_by_name[nm]]
        api_only = [nm for nm in api_by_name if nm not in data_by_name]
        rec = {'name': a['name'], 'neteaseAlbumId': nid, 'n_data': len(data), 'n_api': len(api),
               'api_title': songs[0]['al']['name'] if songs else None,
               'name_not_in_api': name_bad, 'id_mismatch': id_bad,
               'api_only': api_only}
        report.append(rec)
        flag = 'OK' if not name_bad and not id_bad and not api_only and len(data) == len(api) else 'DIFF'
        print('[%d/%d] %-34s data=%d api=%d %s' % (i + 1, len(albums), a['name'][:32],
                                                   len(data), len(api), flag))
        if name_bad:
            print('   不在官方专辑:', name_bad[:6], '共', len(name_bad))
        if id_bad:
            print('   id不符:', id_bad[:4], '共', len(id_bad))
        if api_only:
            print('   官方有但本地缺:', api_only[:4], '共', len(api_only))
        time.sleep(0.6)
    json.dump(report, open(r'tools\_audit_tracks_result.json', 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    tot_bad = sum(len(r['name_not_in_api']) for r in report)
    tot_id = sum(len(r['id_mismatch']) for r in report)
    tot_miss = sum(len(r['api_only']) for r in report)
    print('\n汇总: 本地曲名不在官方专辑 %d 条, id 不符 %d 条, 官方有而本地缺 %d 条'
          % (tot_bad, tot_id, tot_miss))


if __name__ == '__main__':
    main()
