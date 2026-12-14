# -*- coding: utf-8 -*-
"""核对 data.js 中 43 张专辑的网易云 albumId 是否真实，并比对各专辑曲目。"""
import json, re, time, urllib.request, urllib.parse

OP = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def get(url):
    req = urllib.request.Request(url, headers={
        'Referer': 'https://music.163.com/', 'User-Agent': 'Mozilla/5.0'})
    with OP.open(req, timeout=20) as r:
        return json.loads(r.read().decode('utf-8'))


def album(id_):
    return get('https://music.163.com/api/v1/album/%s' % id_)


def main():
    albums = json.load(open(r'tools\_audit_albums_list.json', encoding='utf-8'))
    out = []
    for i, a in enumerate(albums):
        try:
            d = album(a['id'])
        except Exception as e:
            d = {'code': 'ERR', 'err': repr(e)}
        songs = d.get('songs') or []
        real_name = songs[0]['al']['name'] if songs else None
        rec = {'id': a['id'], 'name': a['name'], 'n_data': len(a['tracks']),
               'n_api': len(songs), 'api_name': real_name,
               'ok': bool(songs) and real_name == a['name']}
        if songs:
            api_names = [s['name'] for s in songs]
            data_names = a['tracks']
            rec['missing_in_api'] = [n for n in data_names if n not in api_names][:8]
            rec['missing_count'] = len([n for n in data_names if n not in api_names])
            rec['extra_in_api'] = [n for n in api_names if n not in data_names][:8]
        else:
            rec['code'] = d.get('code')
        out.append(rec)
        print('[%d/%d] %-42s data=%d api=%d %s' % (
            i + 1, len(albums), a['name'][:40], len(a['tracks']), len(songs),
            'OK' if rec['ok'] else 'MISMATCH'))
        if songs and rec.get('missing_count'):
            print('      data 多出:', rec['missing_in_api'], '共', rec['missing_count'])
        if songs and rec.get('extra_in_api'):
            print('      api 独有:', rec['extra_in_api'][:4])
        time.sleep(0.7)
    json.dump(out, open(r'tools\_audit_albums_result.json', 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
