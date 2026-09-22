"""Port der 13 Referenztests; pytest oder unittest.
SPDX-License-Identifier: AGPL-3.0-or-later
"""
import unittest
from pathlib import Path
from enki.engine.astro import aspects, calculate, house_for, local_to_utc, separation


from enki.engine.runtime import initialize, verify_files
from tests.support import test_config


class ArithmeticTests(unittest.TestCase):
    def test_wrap(self):
        self.assertEqual(separation(359, 1), 2)

    def test_aspects_from_uploaded_table(self):
        result = aspects({'Merkur': 189 + 7/60, 'Mars': 10 + 37/60,
                          'Saturn': 265 + 58/60, 'Uranus': 267 + 2/60})
        mercury = next(a for a in result if a['a'] == 'Merkur' and a['b'] == 'Mars')
        self.assertEqual(mercury['aspect'], 'Opposition')
        self.assertAlmostEqual(mercury['orb_deg'], 1.5)
        saturn = next(a for a in result if a['a'] == 'Saturn' and a['b'] == 'Uranus')
        self.assertAlmostEqual(saturn['orb_deg'], 1 + 4/60)

    def test_neptune_not_ascendant_conjunction(self):
        distance = separation(277 + 27/60, 253 + 29/60)
        self.assertAlmostEqual(distance, 23 + 58/60)
        self.assertEqual(aspects({'Neptun': 277 + 27/60, 'AC': 253 + 29/60}), [])

    def test_house_wrap_and_exact_cusp(self):
        cusps = [(350 + i*30) % 360 for i in range(12)]
        self.assertEqual(house_for(359, cusps), 1)
        self.assertEqual(house_for(20, cusps), 2)

    def test_vienna_summer(self):
        utc = local_to_utc('1988-09-06', '14:30', 'Europe/Vienna')
        self.assertEqual(utc.isoformat(), '1988-09-06T12:30:00+00:00')

    def test_dst_missing(self):
        with self.assertRaisesRegex(ValueError, 'existiert'):
            local_to_utc('2024-03-31', '02:30', 'Europe/Vienna')

    def test_dst_ambiguous(self):
        with self.assertRaisesRegex(ValueError, 'Doppelte'):
            local_to_utc('2024-10-27', '02:30', 'Europe/Vienna')
        a = local_to_utc('2024-10-27', '02:30', 'Europe/Vienna', 0)
        b = local_to_utc('2024-10-27', '02:30', 'Europe/Vienna', 1)
        self.assertEqual((b-a).total_seconds(), 3600)


class EphemerisTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Rounded positions transcribed from the user's 1988 reference image.
        # Vienna city centre is an explicit approximation, not Hernals coordinates.
        cls.payload = {'date': '1988-09-06', 'time': '14:30', 'timezone': 'Europe/Vienna',
                       'lat': 48.2082, 'lon': 16.3738, 'time_quality': 'exact', 'node_mode': 'true'}
        config = test_config()
        initialize(config.ephe_path, config.manifest_path)
        cls.r = calculate(cls.payload)

    def test_reference_planets_within_two_arcminutes(self):
        reference = {'Sonne':164+7/60, 'Mond':113+5/60, 'Merkur':189+7/60,
                     'Venus':118+59/60, 'Mars':10+37/60, 'Jupiter':65+35/60,
                     'Saturn':265+58/60, 'Uranus':267+2/60, 'Neptun':277+27/60,
                     'Pluto':220+24/60}
        for name, expected in reference.items():
            with self.subTest(name=name):
                self.assertLess(separation(self.r['planets'][name]['longitude'], expected), 2/60)

    def test_axes_and_retrograde(self):
        self.assertEqual(self.r['axes']['AC']['sign'], 'Schütze')
        self.assertEqual(self.r['axes']['MC']['sign'], 'Waage')
        self.assertTrue(self.r['planets']['Mars']['retrograde'])
        self.assertTrue(self.r['planets']['Neptun']['retrograde'])
        self.assertFalse(self.r['planets']['Sonne']['retrograde'])

    def test_no_silent_fallback(self):
        for name, p in self.r['planets'].items():
            with self.subTest(name=name):
                self.assertTrue(p['returned_flags'] & 2)
                self.assertFalse(p['returned_flags'] & 4)

    def test_invalid_coordinate(self):
        with self.assertRaises(ValueError):
            calculate({**self.payload, 'lat': float('nan')})

    def test_unknown_time_rejected(self):
        with self.assertRaises(ValueError):
            calculate({**self.payload, 'time_quality': 'unknown'})

    def test_missing_ephemeris_rejected(self):
        from unittest.mock import patch
        config = test_config()
        ROOT = config.ephe_path
        original = Path.is_file
        with patch.object(Path, 'is_file', lambda p: False if p == ROOT/'semo_18.se1' else original(p)):
            with self.assertRaisesRegex(RuntimeError, 'fehlt'):
                verify_files(config.ephe_path, config.manifest_path)


if __name__ == '__main__':
    unittest.main(verbosity=2)
