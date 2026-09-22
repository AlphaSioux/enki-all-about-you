"""Reproducible tropical geocentric natal data, for single-user notebook use.

SPDX-License-Identifier: AGPL-3.0-or-later
House assignment uses longitude between cusps, not the optional 5-degree rule.
Swiss Ephemeris has global settings: do not use this module concurrently.
"""
from collections import Counter
from datetime import datetime, timezone
from itertools import combinations
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
import hashlib
import json
import math

SIGNS = ['Widder', 'Stier', 'Zwillinge', 'Krebs', 'Löwe', 'Jungfrau',
         'Waage', 'Skorpion', 'Schütze', 'Steinbock', 'Wassermann', 'Fische']
ELEMENTS = ['Feuer', 'Erde', 'Luft', 'Wasser']
QUALITIES = ['kardinal', 'fix', 'veränderlich']
ANGLES = {'Konjunktion': 0, 'Sextil': 60, 'Quadrat': 90,
          'Trigon': 120, 'Quinkunx': 150, 'Opposition': 180}
ROOT = Path(__file__).resolve().parent


def separation(a, b):
    return abs((a - b + 180) % 360 - 180)


def zodiac(longitude):
    """Preserve full precision for calculations; format rounded seconds separately."""
    index = int((longitude % 360) // 30)
    within = longitude % 30
    seconds = int(round((longitude % 360) * 3600)) % (360 * 3600)
    display_sign, local_seconds = divmod(seconds, 30 * 3600)
    degree, remainder = divmod(local_seconds, 3600)
    minute, second = divmod(remainder, 60)
    return {'sign': SIGNS[index], 'degree_in_sign': within,
            'display': f'{degree:02d}°{minute:02d}′{second:02d}″ {SIGNS[display_sign]}'}


def local_to_utc(date, time, tz_name, fold=None):
    """Reject nonexistent spring times and require fold at autumn ambiguity."""
    if fold is not None and (type(fold) is not int or fold not in (0, 1)):
        raise ValueError('fold muss 0 oder 1 sein.')
    naive = datetime.fromisoformat(f'{date}T{time}')
    if naive.tzinfo is not None:
        raise ValueError('Lokale Uhrzeit ohne UTC-Offset eingeben; timezone separat angeben.')
    try:
        tz = ZoneInfo(tz_name)
    except ZoneInfoNotFoundError as exc:
        raise ValueError('IANA-Zeitzone fehlt oder Zeitzonendaten sind nicht verfügbar.') from exc
    candidates = []
    for choice in (0, 1):
        aware = naive.replace(tzinfo=tz, fold=choice)
        utc = aware.astimezone(timezone.utc)
        if utc.astimezone(tz).replace(tzinfo=None) == naive:
            if all(utc != item[1] for item in candidates):
                candidates.append((choice, utc))
    if not candidates:
        raise ValueError('Diese lokale Uhrzeit existiert wegen Zeitumstellung nicht.')
    if len(candidates) == 2 and fold is None:
        raise ValueError('Doppelte Uhrzeit bei Zeitumstellung: fold=0 (erste) oder fold=1 (zweite) klären.')
    selected = next((utc for choice, utc in candidates if choice == fold), candidates[0][1])
    return selected


def house_for(longitude, cusps):
    for index, start in enumerate(cusps):
        width = (cusps[(index + 1) % 12] - start) % 360
        if (longitude - start) % 360 < width:
            return index + 1
    raise ValueError('Keine eindeutige Hauszuordnung möglich.')


def orb_limit(a, b, angle):
    luminary = a in ('Sonne', 'Mond') or b in ('Sonne', 'Mond')
    base = {0: 8 if luminary else 6, 180: 8 if luminary else 6,
            90: 7 if luminary else 6, 120: 7 if luminary else 6,
            60: 5 if luminary else 4, 150: 3}[angle]
    if any(x in {'AC', 'MC', 'Mondknoten', 'Lilith', 'Chiron', 'Pholus'} for x in (a, b)):
        base = min(base, 3 if any(x in {'Lilith', 'Chiron', 'Pholus'} for x in (a, b)) else 4)
    return base


def aspects(positions):
    result = []
    for (a, pa), (b, pb) in combinations(positions.items(), 2):
        if a in ('AC', 'MC') and b in ('AC', 'MC'):
            continue
        distance = separation(pa, pb)
        for label, angle in ANGLES.items():
            orb = abs(distance - angle)
            limit = orb_limit(a, b, angle)
            if orb <= limit:
                result.append({'a': a, 'b': b, 'aspect': label, 'angle_deg': angle,
                               'separation_deg': distance, 'orb_deg': orb, 'allowed_orb_deg': limit})
    return sorted(result, key=lambda item: (item['orb_deg'], item['a'], item['b']))


def calculate(payload):
    from bootstrap_astro import bootstrap
    runtime = bootstrap()
    import swisseph as swe
    required = ('date', 'time', 'timezone', 'lat', 'lon')
    if any(key not in payload for key in required):
        raise ValueError('Benötigt: date, time, timezone, lat, lon. Keine Ortskoordinaten erfinden.')
    for key, low, high in (('lat', -90, 90), ('lon', -180, 180)):
        value = payload[key]
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not low <= value <= high:
            raise ValueError(f'Ungültige Koordinate {key}.')
    quality = payload.get('time_quality')
    if quality not in ('exact', 'approximate'):
        raise ValueError('time_quality muss exact oder approximate sein. Unbekannte Uhrzeit: keine Vollberechnung.')
    node = payload.get('node_mode', 'true')
    if node not in ('true', 'mean'):
        raise ValueError('node_mode muss true oder mean sein.')
    # Use a deliberately limited range matching the supplied modern data bundle.
    utc = local_to_utc(payload['date'], payload['time'], payload['timezone'], payload.get('fold'))
    if not 1800 <= utc.year <= 2399:
        raise ValueError('Dieses Paket unterstützt Geburtsjahre 1800 bis 2399.')
    if abs(payload['lat']) >= 66:
        raise ValueError('Placidus in dieser geografischen Breite nicht freigegeben; anderes Häusersystem separat klären.')
    jd_tt, jd_ut = swe.utc_to_jd(utc.year, utc.month, utc.day, utc.hour, utc.minute,
                               utc.second + utc.microsecond / 1e6, swe.GREG_CAL)
    ids = {'Sonne': swe.SUN, 'Mond': swe.MOON, 'Merkur': swe.MERCURY,
           'Venus': swe.VENUS, 'Mars': swe.MARS, 'Jupiter': swe.JUPITER,
           'Saturn': swe.SATURN, 'Uranus': swe.URANUS, 'Neptun': swe.NEPTUNE,
           'Pluto': swe.PLUTO, 'Mondknoten': swe.TRUE_NODE if node == 'true' else swe.MEAN_NODE,
           'Lilith': swe.MEAN_APOG, 'Chiron': swe.CHIRON, 'Pholus': swe.PHOLUS}
    # Explicit flags=0: tropical degrees. Never infer house system from an image.
    cusps, axes = swe.houses_ex(jd_ut, payload['lat'], payload['lon'], b'P', 0)
    cusps = list(cusps)
    if len(cusps) != 12 or not all(math.isfinite(v) for v in cusps):
        raise RuntimeError('Ungültiges Häusersystem-Ergebnis.')
    bodies = {}
    warnings = []
    for name, pid in ids.items():
        values, flags = swe.calc_ut(jd_ut, pid, swe.FLG_SWIEPH | swe.FLG_SPEED)
        if not flags & swe.FLG_SWIEPH or flags & swe.FLG_MOSEPH:
            raise RuntimeError(f'{name}: keine verifizierte SWIEPH-Dateiberechnung.')
        lng, lat, _, speed = values[:4]
        if not all(math.isfinite(v) for v in (lng, lat, speed)):
            raise RuntimeError(f'{name}: ungültige Rechenwerte.')
        nearest = min(range(12), key=lambda i: separation(lng, cusps[i]))
        bodies[name] = {'longitude': lng, 'latitude': lat, 'speed_deg_day': speed,
                        'retrograde': speed < 0, **zodiac(lng),
                        'house': house_for(lng, cusps), 'returned_flags': flags,
                        'nearest_cusp': nearest + 1,
                        'nearest_cusp_distance_deg': separation(lng, cusps[nearest])}
    axis_values = {'AC': axes[0], 'DC': (axes[0] + 180) % 360,
                   'MC': axes[1], 'IC': (axes[1] + 180) % 360}
    positions = {name: data['longitude'] for name, data in bodies.items()}
    positions.update({name: axis_values[name] for name in ('AC', 'MC')})
    if quality == 'approximate':
        warnings.append('Geburtszeit ungefähr: Achsen/Häuser zeitabhängig; nahe Grenzen nicht als gesichert deuten.')
    warnings.append('Hauszuordnung nach ekliptischer Länge; keine automatische Vorverlegung in das nächste Haus.')
    warnings.append('Ephemeriden aus Nutzer-ZIP übernommen; zugrunde liegende JPL-Version nicht verifiziert.')
    elements = Counter(ELEMENTS[int(bodies[n]['longitude'] // 30) % 4] for n in list(ids)[:10])
    qualities = Counter(QUALITIES[int(bodies[n]['longitude'] // 30) % 3] for n in list(ids)[:10])
    return {'schema_version': '2.0.0', 'input': payload, 'runtime': runtime,
            'utc': utc.isoformat(), 'jd_ut1': jd_ut, 'jd_tt': jd_tt,
            'settings': {'zodiac': 'tropical', 'view': 'geocentric', 'houses': 'Placidus',
                         'node': node, 'lilith': 'mean_apogee',
                         'house_assignment': 'ecliptic_longitude_between_cusps',
                         'orb_rules': 'astro_engine.py/orb_limit'},
            'ephemeris_sha256': {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
                                 for p in sorted((ROOT / 'seph').glob('*.se1'))},
            'planets': bodies, 'cusps': cusps,
            'axes': {key: {'longitude': value, **zodiac(value)} for key, value in axis_values.items()},
            'aspects': aspects(positions),
            'axis_distances': {n: {a: separation(p['longitude'], lon) for a, lon in axis_values.items()}
                               for n, p in bodies.items()},
            'unweighted_planet_counts': {'elements': dict(elements), 'qualities': dict(qualities)},
            'warnings': warnings}


def report_text(result):
    lines = ['# Berechnete Horoskopdaten', '', f"UTC: {result['utc']}",
             'Tropisch / geozentrisch / Placidus', '',
             '| Faktor | Position | Haus | Rückläufig |', '|---|---|---:|---|']
    for name, p in result['planets'].items():
        lines.append(f"| {name} | {p['display']} | {p['house']} | {'Ja' if p['retrograde'] else 'Nein'} |")
    lines += ['', '## Achsen', '']
    lines += [f"- {name}: {p['display']}" for name, p in result['axes'].items()]
    lines += ['', '## Berechnete Aspekte', '', '| A | B | Aspekt | Orb |', '|---|---|---|---:|']
    lines += [f"| {a['a']} | {a['b']} | {a['aspect']} | {a['orb_deg']:.4f}° |" for a in result['aspects']]
    lines += ['', '## Hinweise', ''] + ['- ' + warning for warning in result['warnings']]
    return '\n'.join(lines) + '\n'


def run(payload, output_dir):
    """Each run has its own output directory to avoid mixing different people."""
    result = calculate(payload)
    destination = Path(output_dir)
    destination.mkdir(parents=True, exist_ok=True)
    (destination / 'horoskop.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), 'utf-8')
    (destination / 'horoskop_daten.md').write_text(report_text(result), 'utf-8')
    return result


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('input_json', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    run(json.loads(args.input_json.read_text('utf-8')), args.output)
    print(f'Berechnung gespeichert: {args.output}')
