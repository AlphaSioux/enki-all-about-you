#!/bin/bash
# Builds the cp313/cp314 manylinux wheels for pyswisseph 2.10.3.2 from the unmodified sdist.
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Run from the quellen/ folder (Linux shell, Docker required):
#   docker run --rm -v "$PWD:/io" quay.io/pypa/manylinux2014_x86_64 bash /io/build_manylinux_wheels.sh
# Result: out/*.whl
set -euo pipefail
cd /io
rm -rf raw out && mkdir -p raw out
for tag in cp313-cp313 cp314-cp314; do
  py=/opt/python/$tag/bin/python
  "$py" -m pip install --quiet --disable-pip-version-check 'setuptools>=70' wheel
  # Hide pkg-config so setup.py compiles the bundled sqlite3: no external .so dependency.
  PKG_CONFIG_LIBDIR=/nonexistent PKG_CONFIG_PATH= CC=gcc CXX=g++ "$py" -m pip wheel --no-deps \
    --no-build-isolation --no-index --disable-pip-version-check --wheel-dir raw pyswisseph-2.10.3.2.tar.gz
done
for w in raw/*.whl; do
  auditwheel repair --strip --plat manylinux2014_x86_64 --wheel-dir out "$w"
done
sha256sum out/*.whl
