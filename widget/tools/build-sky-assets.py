# SPDX-License-Identifier: AGPL-3.0-or-later
"""Lädt freie Himmelstexturen und erzeugt gehashte Laufzeit-Assets samt Herkunftsnachweis."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
from urllib.request import Request, urlopen

from PIL import Image, ImageStat


EXPOSURE = 1.35
NASA_URL = "https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/milkyway_2020_4k.exr"
SSS = "https://www.solarsystemscope.com/textures/download/"
SOURCES = {
    "sonne": (SSS + "2k_sun.jpg", "CC BY 4.0, INOVE / Solar System Scope"),
    "mond": (SSS + "2k_moon.jpg", "CC BY 4.0, INOVE / Solar System Scope"),
    "merkur": (SSS + "2k_mercury.jpg", "CC BY 4.0, INOVE / Solar System Scope"),
    "venus": (SSS + "2k_venus_surface.jpg", "CC BY 4.0, INOVE / Solar System Scope"),
    "mars": (SSS + "2k_mars.jpg", "CC BY 4.0, INOVE / Solar System Scope"),
    "jupiter": (SSS + "2k_jupiter.jpg", "CC BY 4.0, INOVE / Solar System Scope"),
    "saturn": (SSS + "2k_saturn.jpg", "CC BY 4.0, INOVE / Solar System Scope"),
    "saturnring": (SSS + "2k_saturn_ring_alpha.png", "CC BY 4.0, INOVE / Solar System Scope"),
    "uranus": (SSS + "2k_uranus.jpg", "CC BY 4.0, INOVE / Solar System Scope"),
    "neptun": (SSS + "2k_neptune.jpg", "CC BY 4.0, INOVE / Solar System Scope"),
    "pluto": ("https://d2pn8kiwq2w21t.cloudfront.net/original_images/jpegPIA11707.jpg",
              "NASA/JPL-Caltech/JHUAPL/SwRI, Pluto Color Map PIA11707"),
}


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def download(url: str, target: Path) -> None:
    request = Request(url, headers={"User-Agent": "Enki-Asset-Build/1.0"})
    with urlopen(request, timeout=120) as response, target.open("wb") as output:
        shutil.copyfileobj(response, output)


def magick(*args: str) -> None:
    executable = shutil.which("magick") or shutil.which("convert")
    if not executable:
        raise RuntimeError("ImageMagick (magick/convert) fehlt; EXR-Aufbereitung ist nicht möglich.")
    subprocess.run([executable, *args], check=True)


def hashed_copy(source: Path, output: Path, stem: str, suffix: str) -> tuple[str, str]:
    digest = sha256(source)
    filename = f"{stem}.{digest[:12]}.{suffix}"
    shutil.copyfile(source, output / filename)
    return filename, digest


def galactic_center_percentile(path: Path) -> float:
    """Per NASA-Projektion: RA 0 in der Mitte, RA nimmt nach links zu."""
    with Image.open(path).convert("RGB") as image:
        gray = image.convert("L")
        values = sorted(gray.getdata())
        ra, dec = 266.417, -29.008
        x = int((((180 - ra) % 360) / 360) * image.width) % image.width
        y = int(((90 - dec) / 180) * image.height)
        radius = max(2, image.width // 256)
        sample = ImageStat.Stat(gray.crop((x - radius, y - radius, x + radius + 1, y + radius + 1))).mean[0]
        rank = sum(value <= sample for value in values) / len(values)
        return rank


def build(output: Path) -> None:
    output.mkdir(parents=True, exist_ok=True)
    generated = datetime.now(timezone.utc).isoformat()
    files: dict[str, dict[str, str | int | float]] = {}
    with tempfile.TemporaryDirectory(prefix="enki-sky-") as folder:
        temp = Path(folder)
        exr = temp / "milkyway.exr"
        download(NASA_URL, exr)
        source_hash = sha256(exr)
        for logical, size in (("milchstrasse-hoch", "4096x2048!"), ("milchstrasse-mittel", "2048x1024!"),
                              ("milchstrasse-notfall", "512x256!")):
            prepared = temp / f"{logical}.webp"
            # Linearer EXR: erst im linearen Licht verkleinern (richtig gemittelt und um ein
            # Vielfaches schneller, da -fx jeden Bildpunkt einzeln auswertet), dann Belichtung,
            # Reinhard x/(x+1) und zum Schluss der sRGB-Transfer durch ImageMagick.
            magick(str(exr), "-colorspace", "RGB", "-resize", size,
                   "-fx", f"(u*{EXPOSURE})/(u*{EXPOSURE}+1)",
                   "-colorspace", "sRGB", "-quality", "86", str(prepared))
            filename, digest = hashed_copy(prepared, output, logical, "webp")
            files[logical] = {"filename": filename, "sha256": digest, "width": int(size.split("x")[0]),
                              "height": int(size.split("x")[1].rstrip("!")), "source_url": NASA_URL,
                              "source_sha256": source_hash, "downloaded_at": generated,
                              "license": "NASA/Goddard SVS; Gaia DR2: ESA/Gaia/DPAC"}
        rank = galactic_center_percentile(output / str(files["milchstrasse-notfall"]["filename"]))
        if rank < .95:
            raise RuntimeError(f"Milchstraßen-Ausrichtung falsch: galaktisches Zentrum nur Perzentil {rank:.3f}.")

        for logical, (url, license_name) in SOURCES.items():
            suffix = "png" if logical == "saturnring" else "jpg"
            raw = temp / f"{logical}.{suffix}"
            download(url, raw)
            source_hash = sha256(raw)
            prepared = temp / f"{logical}.{'png' if logical == 'saturnring' else 'webp'}"
            if logical == "saturnring":
                magick(str(raw), "-resize", "1024x512!", str(prepared))
                out_suffix = "png"
            else:
                magick(str(raw), "-resize", "1024x512!", "-quality", "86", str(prepared))
                out_suffix = "webp"
            filename, digest = hashed_copy(prepared, output, logical, out_suffix)
            files[logical] = {"filename": filename, "sha256": digest, "width": 1024, "height": 512,
                              "source_url": url, "source_sha256": source_hash, "downloaded_at": generated,
                              "license": license_name}

    manifest = {
        "version": 1, "generated_at": generated, "files": files,
        "processing": {"milky_way_exposure": EXPOSURE, "tone_mapping": "Reinhard x/(x+1)",
                       "transfer": "linear nach sRGB", "galactic_center_percentile": rank},
    }
    (output / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", "utf-8")
    (output / "provenance.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", "utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Freie Himmelstexturen für Enki aufbereiten")
    parser.add_argument("output", nargs="?", default="assets-generated", type=Path)
    build(parser.parse_args().output.resolve())
