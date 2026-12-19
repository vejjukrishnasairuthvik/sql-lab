import type { Database } from 'sql.js';
import type { Cell } from '../data/types';
import { runQuery } from './sqlcore';

export interface ColumnDiff {
  missing: string[];
  extra: string[];
  /** True when the same column names come back in a different order. */
  reordered: boolean;
}

export interface Comparison {
  ran: boolean;
  error?: string;
  columnsMatch: boolean;
  columnDiff: ColumnDiff;
  rowCountMatch: boolean;
  rowsMatch: boolean;
  orderMatch: boolean;
  expectedRows: number;
  actualRows: number;
  missingRows: Cell[][];
  extraRows: Cell[][];
}

export interface GradeReport {
  pass: boolean;
  visible: Comparison;
  hidden: Comparison;
  headline: string;
  reasons: string[];
  hiddenFailed: boolean;
}

const ORDER_IGNORED_NAMES = new Set(['row_number', 'rank', 'dense_rank', 'ntile']);

function normNumber(n: number): string {
  if (!Number.isFinite(n)) return 'NaN';
  const rounded = Math.round(n * 10000) / 10000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

export function normalizeCell(v: Cell): string {
  if (v === null || v === undefined) return '\u0000NULL';
  if (typeof v === 'number') return normNumber(v);
  return String(v);
}

function rowKey(row: Cell[]): string {
  return row.map(normalizeCell).join('\u001f');
}

function multiset(rows: Cell[][]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = rowKey(r);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

function diffRows(expected: Cell[][], actual: Cell[][]): { missing: Cell[][]; extra: Cell[][] } {
  const exp = multiset(expected);
  const act = multiset(actual);
  const missing: Cell[][] = [];
  const extra: Cell[][] = [];
  for (const [k, n] of exp) {
    const have = act.get(k) ?? 0;
    if (have < n) {
      const row = expected.find((r) => rowKey(r) === k);
      if (row) for (let i = 0; i < n - have; i++) missing.push(row);
    }
  }
  for (const [k, n] of act) {
    const want = exp.get(k) ?? 0;
    if (n > want) {
      const row = actual.find((r) => rowKey(r) === k);
      if (row) for (let i = 0; i < n - want; i++) extra.push(row);
    }
  }
  return { missing: missing.slice(0, 8), extra: extra.slice(0, 8) };
}

function compareColumns(expected: string[], actual: string[]): ColumnDiff {
  const e = expected.map((c) => c.trim().toLowerCase());
  const a = actual.map((c) => c.trim().toLowerCase());
  const sameSet = e.length === a.length && [...e].sort().join('\u001f') === [...a].sort().join('\u001f');
  const reordered = sameSet && e.some((c, i) => c !== a[i]);
  if (reordered) return { missing: [], extra: [], reordered: true };
  const missing = expected.filter((c, i) => a[i] !== c.trim().toLowerCase());
  const extra = actual.filter((c, i) => e[i] !== c.trim().toLowerCase());
  return { missing, extra, reordered: false };
}

export function compareResults(
  expected: { columns: string[]; rows: Cell[][] },
  actual: { columns: string[]; rows: Cell[][] },
  orderMatters: boolean,
): Comparison {
  const columnDiff = compareColumns(expected.columns, actual.columns);
  const columnsMatch = !columnDiff.reordered && columnDiff.missing.length === 0 && columnDiff.extra.length === 0;
  const rowCountMatch = expected.rows.length === actual.rows.length;
  const { missing, extra } = diffRows(expected.rows, actual.rows);
  const rowsMatch = missing.length === 0 && extra.length === 0;
  let orderMatch = true;
  if (orderMatters && rowsMatch && rowCountMatch) {
    orderMatch = expected.rows.every((r, i) => rowKey(r) === rowKey(actual.rows[i]));
  }
  return {
    ran: true,
    columnsMatch,
    columnDiff,
    rowCountMatch,
    rowsMatch,
    orderMatch,
    expectedRows: expected.rows.length,
    actualRows: actual.rows.length,
    missingRows: missing,
    extraRows: extra,
  };
}

function reasonList(cmp: Comparison, label: string): string[] {
  const out: string[] = [];
  if (!cmp.ran) {
    out.push(`${label}: the query did not run (${cmp.error}).`);
    return out;
  }
  if (!cmp.columnsMatch) {
    if (cmp.columnDiff.reordered) {
      out.push(`${label}: the columns are right but in the wrong order.`);
    } else {
      if (cmp.columnDiff.missing.length) out.push(`${label}: missing column(s) ${cmp.columnDiff.missing.map((c) => `"${c}"`).join(', ')}.`);
      if (cmp.columnDiff.extra.length) out.push(`${label}: unexpected column(s) ${cmp.columnDiff.extra.map((c) => `"${c}"`).join(', ')}.`);
      if (!cmp.columnDiff.missing.length && !cmp.columnDiff.extra.length) out.push(`${label}: the column count does not match the expected output.`);
    }
  }
  if (cmp.columnsMatch && !cmp.rowCountMatch) {
    out.push(`${label}: expected ${cmp.expectedRows} row${cmp.expectedRows === 1 ? '' : 's'}, got ${cmp.actualRows}.`);
  }
  if (cmp.columnsMatch && !cmp.rowsMatch) {
    if (cmp.missingRows.length) out.push(`${label}: ${cmp.missingRows.length}${cmp.missingRows.length === 8 ? '+' : ''} row(s) that should be there are missing.`);
    if (cmp.extraRows.length) out.push(`${label}: ${cmp.extraRows.length}${cmp.extraRows.length === 8 ? '+' : ''} row(s) that should not be there are present.`);
  }
  if (cmp.columnsMatch && cmp.rowsMatch && cmp.rowCountMatch && !cmp.orderMatch) {
    out.push(`${label}: the rows are right but the order is wrong. This problem asks for a specific ORDER BY.`);
  }
  return out;
}

export interface GradeOptions {
  userSql: string;
  referenceSql: string;
  orderMatters: boolean;
  visibleDb: Database;
  hiddenDb: Database;
}

export function grade(opts: GradeOptions): GradeReport {
  const { userSql, referenceSql, orderMatters, visibleDb, hiddenDb } = opts;

  const refVisible = runQuery(visibleDb, referenceSql);
  const refHidden = runQuery(hiddenDb, referenceSql);
  if (!refVisible.ok || !refHidden.ok) {
    return {
      pass: false,
      visible: blankComparison(),
      hidden: blankComparison(),
      headline: 'Reference solution failed to run - this challenge is misconfigured',
      reasons: [refVisible.ok ? '' : refVisible.error, refHidden.ok ? '' : refHidden.error].filter(Boolean),
      hiddenFailed: false,
    };
  }

  const userVisible = runQuery(visibleDb, userSql);
  const userHidden = runQuery(hiddenDb, userSql);

  const visible: Comparison = userVisible.ok
    ? compareResults(refVisible.result, userVisible.result, orderMatters)
    : { ...blankComparison(), ran: false, error: userVisible.error };
  const hidden: Comparison = userHidden.ok
    ? compareResults(refHidden.result, userHidden.result, orderMatters)
    : { ...blankComparison(), ran: false, error: userHidden.error };

  const visiblePass = passOf(visible);
  const hiddenPass = passOf(hidden);
  const pass = visiblePass && hiddenPass;

  const reasons: string[] = [];
  let headline: string;
  if (pass) {
    headline = 'Correct. Your query matches the reference on the visible data and on the hidden edge-case data.';
  } else if (!userVisible.ok) {
    headline = 'Your query did not run.';
    reasons.push(`SQLite said: ${userVisible.error}`);
  } else if (!visiblePass) {
    headline = 'Not yet. The result set does not match on the visible data.';
    reasons.push(...reasonList(visible, 'Visible data'));
  } else {
    headline = 'Works on the sample data, fails on the hidden edge-case data.';
    reasons.push(...reasonList(hidden, 'Hidden data'));
    reasons.push('Hardcoded values and shortcuts that ignore NULLs, ties or empty groups break exactly here. Make the query answer the question, not the sample.');
  }

  return { pass, visible, hidden, headline, reasons, hiddenFailed: visiblePass && !hiddenPass };
}

function passOf(c: Comparison): boolean {
  return c.ran && c.columnsMatch && c.rowCountMatch && c.rowsMatch && c.orderMatch;
}

function blankComparison(): Comparison {
  return {
    ran: true,
    columnsMatch: false,
    columnDiff: { missing: [], extra: [], reordered: false },
    rowCountMatch: false,
    rowsMatch: false,
    orderMatch: false,
    expectedRows: 0,
    actualRows: 0,
    missingRows: [],
    extraRows: [],
  };
}

export function isRankColumn(name: string): boolean {
  return ORDER_IGNORED_NAMES.has(name.toLowerCase());
}
