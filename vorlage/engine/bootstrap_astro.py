"""Offline installation into an isolated package directory; no network access.

SPDX-License-Identifier: AGPL-3.0-or-later
Wheels are selected by actual Python/ABI/platform compatibility, never renamed.
"""
from pathlib import Path
import hashlib
import importlib
import json
import platform
import subprocess
import sys

ROOT = Path(__file__).resolve().parent


def verify_files():
    """Detect missing or changed supplied dependencies before executing them."""
    manifest = json.loads((ROOT / 'dependencies.sha256.json').read_text('utf-8'))
    for relative, expected in manifest.items():
        path = ROOT / relative
        if not path.is_file():
            raise RuntimeError(f'Benötigte Datei fehlt: {relative}')
        if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise RuntimeError(f'Dateiprüfung fehlgeschlagen: {relative}')


def bootstrap():
    verify_files()
    # pip ships packaging itself even if the standalone package is unavailable.
    try:
        from packaging.tags import sys_tags
        from packaging.utils import parse_wheel_filename
    except ImportError:
        from pip._vendor.packaging.tags import sys_tags
        from pip._vendor.packaging.utils import parse_wheel_filename
    vendor = ROOT / f'.vendor_{sys.implementation.cache_tag}'
    sys.path.insert(0, str(vendor)) if str(vendor) not in sys.path else None
    if not any(vendor.glob('swisseph*.so')):
        supported = set(sys_tags())
        compatible = [p for p in sorted((ROOT / 'wheels').glob('*.whl'))
                      if parse_wheel_filename(p.name)[3] & supported]
        if not compatible:
            raise RuntimeError('Kein kompatibles Offline-Wheel: '
                               f'{platform.python_implementation()} {platform.python_version()}, '
                               f'{platform.system()} {platform.machine()}. '
                               'Passendes Wheel bereitstellen; Berechnung nicht schätzen.')
        result = subprocess.run(
            [sys.executable, '-m', 'pip', 'install', '--no-index', '--no-deps',
             '--disable-pip-version-check', '--target', str(vendor), str(compatible[0])],
            capture_output=True, text=True, timeout=120)
        if result.returncode:
            raise RuntimeError('Offline-Installation fehlgeschlagen: ' + result.stderr[-1500:])
        importlib.invalidate_caches()
    try:
        swe = importlib.import_module('swisseph')
    except ImportError as exc:
        raise RuntimeError('Bibliothek kann in dieser Laufzeit nicht geladen werden. '
                           'Ein zur Python-Version und Linux-Systembibliothek passendes Wheel ist nötig.') from exc
    # A previously imported global module must not silently replace this bundle.
    if not Path(swe.__file__).resolve().is_relative_to(vendor.resolve()):
        raise RuntimeError('Andere swisseph-Bibliothek bereits geladen. Frische Python-Sitzung nutzen.')
    swe.set_ephe_path(str(ROOT / 'seph'))
    for body in (swe.SUN, swe.MOON, swe.CHIRON):
        xx, returned = swe.calc_ut(2451545.0, body, swe.FLG_SWIEPH | swe.FLG_SPEED)
        if not returned & swe.FLG_SWIEPH or returned & swe.FLG_MOSEPH:
            raise RuntimeError('Ephemeriden-Dateien wurden nicht verwendet; kein stiller Ersatz erlaubt.')
    return {'python': platform.python_version(), 'platform': platform.platform(),
            'swisseph': swe.version, 'module': str(swe.__file__),
            'ephemeris_test': 'SWIEPH: Sun, Moon, Chiron', 'offline': True}


if __name__ == '__main__':
    print(json.dumps(bootstrap(), ensure_ascii=False, indent=2))
