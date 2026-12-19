import type { Database, SqlJsStatic } from 'sql.js';
import { datasetSQL } from '../data/sqlgen';
import type { Cell, DatasetDef } from '../data/types';

export const MAX_ROWS = 5000;

export interface QueryResult {
  columns: string[];
  rows: Cell[][];
  ms: number;
  truncated: boolean;
}

export type RunOutcome =
  | { ok: true; result: QueryResult }
  | { ok: false; error: string; hint: string };

export function buildDatabase(SQL: SqlJsStatic, dataset: DatasetDef): Database {
  const db = new SQL.Database();
  db.run('PRAGMA foreign_keys = OFF;');
  db.run(datasetSQL(dataset));
  return db;
}

const WRITE_PATTERN = /^\s*(insert|update|delete|drop|alter|truncate|create|replace|attach|detach|vacuum|reindex)\b/i;

export interface GuardVerdict {
  ok: boolean;
  message?: string;
  hint?: string;
}

/** Static checks that stop runaway or destructive queries before SQLite sees them. */
export function guardQuery(sql: string): GuardVerdict {
  const trimmed = sql.trim();
  if (!trimmed) {
    return { ok: false, message: 'Nothing to run', hint: 'Write a query in the editor first.' };
  }
  const withoutTrailing = trimmed.replace(/;\s*$/, '');
  const code = withoutTrailing.replace(/'([^']|'')*'/g, "''");
  if (code.includes(';')) {
    return {
      ok: false,
      message: 'More than one statement in the editor',
      hint: 'Run one statement at a time. Delete everything after the first semicolon.',
    };
  }
  if (WRITE_PATTERN.test(code)) {
    return {
      ok: false,
      message: 'This lab runs read-only queries',
      hint: 'INSERT / UPDATE / DELETE / DROP are blocked. Use Reset DB to restore the seeded data.',
    };
  }
  if (/with\s+recursive/i.test(code) && !/\bwhere\b/i.test(code) && !/\blimit\b/i.test(code)) {
    return {
      ok: false,
      message: 'Recursive query has no stop condition',
      hint: 'Add a WHERE clause that ends the recursion (for example WHERE d < date) or a LIMIT.',
    };
  }
  return { ok: true };
}

export function runQuery(db: Database, sql: string): RunOutcome {
  const guard = guardQuery(sql);
  if (!guard.ok) {
    return { ok: false, error: guard.message!, hint: guard.hint! };
  }
  const started = performance.now();
  let stmt;
  try {
    stmt = db.prepare(sql.trim().replace(/;\s*$/, ''));
  } catch (err) {
    return { ok: false, error: (err as Error).message, hint: '' };
  }
  const rows: Cell[][] = [];
  let truncated = false;
  try {
    const columns = stmt.getColumnNames();
    while (stmt.step()) {
      if (rows.length >= MAX_ROWS) {
        truncated = true;
        break;
      }
      rows.push(stmt.get() as Cell[]);
    }
    const ms = Math.round((performance.now() - started) * 100) / 100;
    return { ok: true, result: { columns, rows, ms, truncated } };
  } catch (err) {
    return { ok: false, error: (err as Error).message, hint: '' };
  } finally {
    stmt.free();
  }
}
