# SPDX-License-Identifier: AGPL-3.0-or-later
from concurrent.futures import ThreadPoolExecutor
import threading
import unittest
from unittest.mock import Mock, patch

from enki.engine import runtime
from tests.support import test_config


class RuntimeTests(unittest.TestCase):
    def test_real_ephemeris_hashes(self):
        config = test_config()
        hashes = runtime.verify_files(config.ephe_path, config.manifest_path)
        self.assertEqual(len(hashes), 4)
        self.assertIn("semo_18.se1", hashes)

    def test_missing_and_corrupt_file_rejected(self):
        config = test_config()
        from pathlib import Path
        original = Path.is_file
        with patch.object(Path, "is_file", lambda p: False if p.name == "semo_18.se1" else original(p)):
            with self.assertRaisesRegex(RuntimeError, "fehlt"):
                runtime.verify_files(config.ephe_path, config.manifest_path)
        with patch("enki.engine.runtime.hashlib.sha256") as digest:
            digest.return_value.hexdigest.return_value = "incorrect"
            with self.assertRaisesRegex(RuntimeError, "Dateiprüfung fehlgeschlagen"):
                runtime.verify_files(config.ephe_path, config.manifest_path)

    def test_failed_swieph_selftest_does_not_initialize(self):
        config = test_config()
        swe = Mock(SUN=0, MOON=1, CHIRON=15, FLG_SWIEPH=2, FLG_SPEED=256, FLG_MOSEPH=4)
        for flags in (0, 4, 6):
            swe.calc_ut.return_value = ((), flags)
            with patch.dict("sys.modules", {"swisseph": swe}), patch.object(runtime, "_runtime", None):
                with self.assertRaisesRegex(RuntimeError, "kein stiller Ersatz"):
                    runtime.initialize(config.ephe_path, config.manifest_path)
                self.assertIsNone(runtime._runtime)

    def test_start_initialization_is_once_and_locked(self):
        config = test_config()
        swe = Mock(SUN=0, MOON=1, CHIRON=15, FLG_SWIEPH=2, FLG_SPEED=256, FLG_MOSEPH=4,
                   version="test-double")
        def calculation(*args):
            self.assertTrue(runtime.LOCK.locked())
            return (), 2
        swe.calc_ut.side_effect = calculation
        with patch.dict("sys.modules", {"swisseph": swe}), patch.object(runtime, "_runtime", None), \
             patch.object(runtime, "_hashes", None), patch.object(runtime, "_paths", None):
            first = runtime.initialize(config.ephe_path, config.manifest_path)
            second = runtime.initialize(config.ephe_path, config.manifest_path)
            self.assertEqual(first, second)
            self.assertEqual(swe.calc_ut.call_count, 3)
            swe.set_ephe_path.assert_called_once()

    def test_worker_keeps_thread_local_ephemeris_state(self):
        initialized_thread = runtime.run_on_worker(threading.get_ident)
        def caller(_):
            return runtime.run_on_worker(threading.get_ident)
        with ThreadPoolExecutor(max_workers=8) as pool:
            threads = list(pool.map(caller, range(24)))
        self.assertEqual(set(threads), {initialized_thread})
        self.assertNotEqual(initialized_thread, threading.get_ident())
