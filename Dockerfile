# SPDX-License-Identifier: AGPL-3.0-or-later
# Stufe 1: freie Bildquellen herunterladen und reproduzierbar aufbereiten.
FROM python:3.13-slim-trixie AS sky-assets
# libmagickcore-…-extra bringt das OpenEXR-Delegat mit; ohne es kennt ImageMagick kein EXR.
RUN apt-get update && apt-get install -y --no-install-recommends imagemagick libmagickcore-7.q16-10-extra \
    python3-pil ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /build
COPY widget/tools/build-sky-assets.py /build/build-sky-assets.py
RUN /usr/bin/python3 /build/build-sky-assets.py /build/output

# Stufe 2: Widget als eine HTML-Datei bauen (Schriften, Banner und Notfalltextur eingebettet).
FROM node:22-slim AS widget
WORKDIR /widget
COPY widget/package.json widget/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY widget/ ./
COPY --from=sky-assets /build/output /widget/assets-generated
RUN node build.mjs

# Stufe 3: MCP-Server
FROM python:3.13-slim-trixie
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    ENKI_EPHE_PATH=/app/ephe \
    ENKI_EPHE_MANIFEST=/app/dependencies.sha256.json \
    ENKI_GEO_PATH=/app/geo/places.sqlite
WORKDIR /app/server

COPY vorlage/engine/wheels/pyswisseph-2.10.3.2-cp313-cp313-manylinux2014_x86_64.manylinux_2_17_x86_64.whl /tmp/wheels/
COPY server/wheel-requirements.txt /tmp/wheel-requirements.txt
RUN python -m pip install --no-index --no-deps --require-hashes -r /tmp/wheel-requirements.txt
COPY server/ /app/server/
RUN python -m pip install '.[dev]'
COPY vorlage/engine/seph/ /app/ephe/
COPY vorlage/engine/dependencies.sha256.json /app/dependencies.sha256.json
COPY scripts/ /app/scripts/
COPY LICENSE /app/LICENSE
COPY vorlage/quellen/ /app/licenses/
RUN python -m enki.geo.build_index /app/geo
COPY --from=widget /widget/dist/enki-widget.html /app/widget/enki-widget.html
COPY --from=widget /widget/dist/enki-sky.html /app/widget/enki-sky.html
COPY --from=sky-assets /build/output /app/sky-assets
RUN useradd --uid 10001 --create-home enki
USER enki
EXPOSE 8000
CMD ["python", "-m", "enki.app"]
