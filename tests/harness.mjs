import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export function loadImportModule(htmlPath) {
  const html = readFileSync(htmlPath, 'utf8');
  const m = html.match(/<script id="import">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('import script not found');
  const ctx = {
    console, TextDecoder, TextEncoder, DecompressionStream, Blob, Response,
    Uint8Array, Uint16Array, Uint32Array, DataView, ArrayBuffer, setTimeout,
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(m[1], ctx);
  return { IMPORT: ctx.IMPORT };
}
