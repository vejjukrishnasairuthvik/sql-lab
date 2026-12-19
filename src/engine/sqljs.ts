import initSqlJs from 'sql.js';
import type { SqlJsStatic } from 'sql.js';
// Bundled locally by Vite: no CDN, no network at runtime.
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';

let engine: Promise<SqlJsStatic> | null = null;

export function loadSqlEngine(): Promise<SqlJsStatic> {
  if (!engine) {
    engine = initSqlJs({ locateFile: () => wasmUrl });
  }
  return engine;
}
