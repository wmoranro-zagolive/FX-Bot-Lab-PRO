#!/usr/bin/env python3
"""
FX Bot Lab PRO — Actualizador automático de datos históricos
Descarga velas H1 frescas de Dukascopy (BID) para XAUUSD y EURUSD,
las fusiona con las existentes y regenera los JSON columnar comprimidos.

Uso:
  python3 scripts/update_data.py            # actualiza ambos símbolos
  python3 scripts/update_data.py XAUUSD     # solo un símbolo
"""
import urllib.request, lzma, struct, json, datetime, time, sys, os, random
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, 'public', 'static', 'data')

SYMBOLS = {
    'XAUUSD': {'file': 'XAUUSD_H1.json', 'point': 1000},
    'EURUSD': {'file': 'EURUSD_H1.json', 'point': 1000000},
}

def fetch_month(sym, y, m):
    """Descarga un mes de velas H1 BID de Dukascopy. Devuelve lista o None si falló."""
    url = f'https://datafeed.dukascopy.com/datafeed/{sym}/{y}/{m-1:02d}/BID_candles_hour_1.bi5'
    for attempt in range(8):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            data = urllib.request.urlopen(req, timeout=60).read()
            if not data:
                return []
            raw = lzma.decompress(data)
            base = int(datetime.datetime(y, m, 1, tzinfo=datetime.timezone.utc).timestamp())
            out = []
            for i in range(0, len(raw), 24):
                tt, oo, cc, lo, hi, v = struct.unpack('>iiiiif', raw[i:i+24])
                if v == 0 and oo == cc == lo == hi:
                    continue
                out.append((base + tt, oo, hi, lo, cc))
            return out
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return []  # mes aún no publicado (mes en curso)
            time.sleep(1.5 + attempt * 2 + random.random() * 2)
        except Exception:
            time.sleep(1.5 + attempt * 2 + random.random() * 2)
    return None

def fetch_day_h1(sym, y, m, d):
    """Descarga un día de velas min1 y las agrega a H1. Devuelve lista o None."""
    url = f'https://datafeed.dukascopy.com/datafeed/{sym}/{y}/{m-1:02d}/{d:02d}/BID_candles_min_1.bi5'
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            data = urllib.request.urlopen(req, timeout=45).read()
            if not data:
                return []
            raw = lzma.decompress(data)
            base = int(datetime.datetime(y, m, d, tzinfo=datetime.timezone.utc).timestamp())
            # agregar min1 -> H1
            hours = {}
            for i in range(0, len(raw), 24):
                tt, oo, cc, lo, hi, v = struct.unpack('>iiiiif', raw[i:i+24])
                if v == 0 and oo == cc == lo == hi:
                    continue
                t = base + tt
                hkey = t - (t % 3600)
                if hkey not in hours:
                    hours[hkey] = [oo, hi, lo, cc, t]
                else:
                    H = hours[hkey]
                    H[1] = max(H[1], hi)
                    H[2] = min(H[2], lo)
                    if t > H[4]:
                        H[3] = cc; H[4] = t
            return [(k, H[0], H[1], H[2], H[3]) for k, H in sorted(hours.items())]
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return []  # día sin datos (finde) o aún no publicado
            time.sleep(1.5 + attempt * 2 + random.random() * 2)
        except Exception:
            time.sleep(1.5 + attempt * 2 + random.random() * 2)
    return None

def load_existing(path, point):
    """Decodifica el JSON columnar existente a dict {ts: (o,h,l,c)} en enteros raw."""
    if not os.path.exists(path):
        return {}
    d = json.load(open(path))
    out = {}
    t = 0
    for i in range(len(d['dt'])):
        t = d['start'] if i == 0 else t + d['dt'][i]
        out[t] = (d['o'][i], d['h'][i], d['l'][i], d['c'][i])
    return out, d['point']

def update_symbol(sym):
    cfg = SYMBOLS[sym]
    path = os.path.join(DATA_DIR, cfg['file'])
    existing, point = load_existing(path, cfg['point']) if os.path.exists(path) else ({}, cfg['point'])
    if not existing:
        print(f'[{sym}] ERROR: no existe el archivo base {path} — este script solo actualiza, no reconstruye desde cero')
        return False

    last_ts = max(existing)
    last_dt = datetime.datetime.fromtimestamp(last_ts, datetime.timezone.utc)
    now = datetime.datetime.now(datetime.timezone.utc)
    print(f'[{sym}] última vela existente: {last_dt} ({len(existing)} velas)')

    # 1) meses COMPLETOS a re-descargar: desde el mes de la última vela hasta el mes ANTERIOR al actual
    #    (el archivo mensual del mes en curso no se publica hasta que cierra)
    months = []
    y, m = last_dt.year, last_dt.month
    while (y, m) < (now.year, now.month):
        months.append((y, m))
        m += 1
        if m > 12:
            y, m = y + 1, 1

    results = []
    if months:
        print(f'[{sym}] descargando {len(months)} meses completos: {months[0]} → {months[-1]}')
        with ThreadPoolExecutor(max_workers=4) as ex:
            results = list(ex.map(lambda ym: fetch_month(sym, ym[0], ym[1]), months))
        failed = [months[i] for i, r in enumerate(results) if r is None]
        if failed:
            print(f'[{sym}] FALLO en meses {failed} — abortando sin tocar el archivo')
            return False

    # 2) días del MES EN CURSO (archivos diarios min1 agregados a H1),
    #    hasta ayer inclusive (el día de hoy está incompleto)
    yesterday = (now - datetime.timedelta(days=1)).date()
    days = []
    d = datetime.date(now.year, now.month, 1)
    # si la última vela ya está dentro del mes actual, empezar desde su día
    if (last_dt.year, last_dt.month) == (now.year, now.month):
        d = last_dt.date()
    while d <= yesterday and (d.year, d.month) == (now.year, now.month):
        days.append(d)
        d += datetime.timedelta(days=1)
    day_results = []
    if days:
        print(f'[{sym}] descargando {len(days)} días del mes en curso: {days[0]} → {days[-1]}')
        with ThreadPoolExecutor(max_workers=4) as ex:
            day_results = list(ex.map(lambda dd: fetch_day_h1(sym, dd.year, dd.month, dd.day), days))
        failed_days = [days[i] for i, r in enumerate(day_results) if r is None]
        if failed_days:
            # días fallidos no abortan: puede ser festivo/no publicado; solo avisar
            print(f'[{sym}] aviso: días sin datos descargables: {failed_days}')
            day_results = [r for r in day_results if r is not None]

    new_candles = 0
    for r in list(results) + list(day_results):
        for t, oo, hh, ll, cc in r:
            t = int(t)
            if t not in existing:
                new_candles += 1
            existing[t] = (oo, hh, ll, cc)

    if new_candles == 0:
        print(f'[{sym}] sin velas nuevas — nada que hacer')
        return True

    keys = sorted(existing)
    obj = {
        'pair': sym, 'tf': 'H1', 'point': point,
        'start': keys[0],
        'dt': [keys[i] - keys[i - 1] if i else 0 for i in range(len(keys))],
        'o': [existing[k][0] for k in keys],
        'h': [existing[k][1] for k in keys],
        'l': [existing[k][2] for k in keys],
        'c': [existing[k][3] for k in keys],
    }
    tmp = path + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(obj, f, separators=(',', ':'))
    # sanity: el nuevo archivo debe ser >= al viejo y decodificable
    if os.path.getsize(tmp) < os.path.getsize(path) * 0.99:
        print(f'[{sym}] ERROR: el archivo nuevo es más pequeño que el viejo — abortando')
        os.remove(tmp)
        return False
    os.replace(tmp, path)
    d1 = datetime.datetime.fromtimestamp(keys[-1], datetime.timezone.utc)
    print(f'[{sym}] ✅ +{new_candles} velas nuevas → total {len(keys)}, última: {d1}')
    return True

if __name__ == '__main__':
    targets = sys.argv[1:] or list(SYMBOLS)
    ok = True
    for sym in targets:
        if sym not in SYMBOLS:
            print(f'símbolo desconocido: {sym}')
            ok = False
            continue
        ok = update_symbol(sym) and ok
    sys.exit(0 if ok else 1)
