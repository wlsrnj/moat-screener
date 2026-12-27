"""회사마다 마지막 거래일 종가를 받아 시가총액과 1년 등락만 prices.json에 적는다. 표준 라이브러리만 쓴다.

실행: python update_prices.py
"""
import datetime as dt
import json
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote

HERE = Path(__file__).resolve().parent
URL = 'https://query1.finance.yahoo.com/v8/finance/chart/{}?range=2y&interval=1d&events=split'
CLOSED = 17                      # 현지 시각이 이보다 이르면 오늘 줄은 아직 마감 전 값이라 버린다
STALE_DAYS = 10
NEED = 0.95                      # 시장마다 이 비율보다 적게 받으면 고치지 않는다


def fetch(symbol: str):
    for k in range(4):
        try:
            req = urllib.request.Request(URL.format(quote(symbol)), headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=20) as res:
                return json.load(res)['chart']['result'][0]
        except urllib.error.HTTPError as exc:
            if exc.code == 404:
                return None
        except Exception:
            pass
        time.sleep(3 * (k + 1))
    return None


def bars(res: dict) -> list:
    """[(거래소 현지 날짜, 종가)] 마감된 날만."""
    zone = dt.timezone(dt.timedelta(seconds=res['meta']['gmtoffset']))
    now = dt.datetime.now(zone)
    out = []
    for t, c in zip(res.get('timestamp') or [], res['indicators']['quote'][0].get('close') or []):
        day = dt.datetime.fromtimestamp(t, zone).date()
        if c and not (day == now.date() and now.hour < CLOSED):
            out.append((day, c))
    return out


def one(c: dict):
    """(키, 시가총액, 1년 등락, 날짜) 또는 None."""
    res = fetch(c['s'])
    if not res:
        return None
    if (got := bars(res)) == [] or res['meta']['currency'] != ('USD' if c['m'] == 'US' else 'KRW'):
        return None
    day, close = got[-1]
    if (dt.date.today() - day).days > STALE_DAYS:
        return None
    n = c['sh']                                          # shd 날짜의 주식 수. 그 뒤의 분할만 곱한다
    for s in (res.get('events', {}).get('splits') or {}).values():
        if dt.datetime.fromtimestamp(s['date'], dt.timezone.utc).date().isoformat() > c['shd']:
            n *= s['numerator'] / s['denominator']
    before = [p for d, p in got if d <= day - dt.timedelta(days=365)]
    return c['k'], float(f'{n * close:.4g}'), round(close / before[-1] - 1, 3) if before else None, day.isoformat()


def main() -> None:
    companies = json.loads((HERE / 'companies.json').read_text(encoding='utf-8'))['rows']
    with ThreadPoolExecutor(4) as pool:
        got = [x for x in pool.map(one, companies) if x]
    out = {'day': {}, 'krw': None, 'rows': {k: [cap, chg] for k, cap, chg, _ in got}}
    for m in ('US', 'KR'):
        days = [d for k, _, _, d in got if k.startswith(m)]
        want = sum(c['m'] == m for c in companies)
        print(m, len(days), '/', want)
        if len(days) < NEED * want:
            sys.exit(f'{m} 시세를 너무 적게 받아 고치지 않는다')
        out['day'][m] = max(set(days), key=days.count)
    if not (fx := fetch('KRW=X')):
        sys.exit('환율을 받지 못해 고치지 않는다')
    out['krw'] = round(fx['meta']['regularMarketPrice'], 1)
    (HERE / 'prices.json').write_text(json.dumps(out, separators=(',', ':')) + '\n', encoding='utf-8')
    print(out['day'], out['krw'])


if __name__ == '__main__':
    main()
