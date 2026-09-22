// SPDX-License-Identifier: AGPL-3.0-or-later
// Muss vor main.tsx ausgewertet werden, damit main.tsx nicht selbst startet.
(window as { __ENKI_PREVIEW__?: boolean }).__ENKI_PREVIEW__ = true;
export {};
