# SPDX-License-Identifier: AGPL-3.0-or-later
"""Merkt sich je Gespräch nur, welche Kapitel geschrieben wurden.

Bewusst ohne personenbezogene Daten: gespeichert werden ausschließlich die
Buchstaben A–I, geschlüsselt über eine prozesslokale Ableitung der anonymen
Gesprächs-ID. Nur im Arbeitsspeicher, mit Ablauf und Obergrenze.
"""
from collections import OrderedDict
import hashlib
import secrets
import time
from threading import Lock

PARTS = tuple("ABCDEFGHI")
TTL_SECONDS = 12 * 3600
MAX_SESSIONS = 500

_pepper = secrets.token_bytes(32)
_lock = Lock()
_written: "OrderedDict[str, tuple[float, set[str]]]" = OrderedDict()


def _key(session_id):
    if not session_id:
        return None
    return hashlib.sha256(_pepper + str(session_id).encode("utf-8")).hexdigest()


def _prune(now):
    for key, (stamp, _) in list(_written.items()):
        if now - stamp > TTL_SECONDS:
            _written.pop(key, None)
    while len(_written) > MAX_SESSIONS:
        _written.popitem(last=False)


def remember(session_id, parts):
    """Merkt geschriebene Kapitel und liefert den Stand des Gesprächs."""
    valid = {p for p in parts if p in PARTS}
    key = _key(session_id)
    if key is None:
        return sorted(valid)
    now = time.monotonic()
    with _lock:
        _prune(now)
        _, known = _written.get(key, (now, set()))
        known |= valid
        _written[key] = (now, known)
        _written.move_to_end(key)
        return sorted(known)


def written(session_id, extra=()):
    """Stand des Gesprächs, ergänzt um vom Modell gemeldete Kapitel."""
    return remember(session_id, extra)
