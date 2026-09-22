// SPDX-License-Identifier: AGPL-3.0-or-later
declare module "*.webp" { const src: string; export default src; }
declare module "*.woff2" { const bytes: Uint8Array<ArrayBuffer>; export default bytes; }
