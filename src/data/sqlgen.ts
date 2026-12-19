import type { Cell, DatasetDef, TableDef } from './types';

/** Deterministic PRNG so every build, browser and Node run sees identical data. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Gen {
  private r: () => number;
  constructor(seed: number) {
    this.r = rng(seed);
  }
  next(): number {
    return this.r();
  }
  int(min: number, max: number): number {
    return min + Math.floor(this.r() * (max - min + 1));
  }
  chance(p: number): boolean {
    return this.r() < p;
  }
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.r() * items.length)];
  }
  pickMany<T>(items: readonly T[], n: number): T[] {
    const copy = items.slice();
    const out: T[] = [];
    for (let i = 0; i < n && copy.length; i++) {
      out.push(copy.splice(Math.floor(this.r() * copy.length), 1)[0]);
    }
    return out;
  }
  /** Money rounded to 2dp, as a JS number. */
  money(min: number, max: number): number {
    return Math.round((min + this.r() * (max - min)) * 100) / 100;
  }
}

const DAY = 86400000;

export function dateAt(base: string, dayOffset: number): string {
  const d = new Date(base + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + dayOffset);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

export function dateTimeAt(base: string, dayOffset: number, hour: number, minute = 0): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${dateAt(base, dayOffset)} ${p(hour)}:${p(minute)}:${p(Math.floor((hour * 7 + minute * 3) % 60))}`;
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso.slice(0, 10) + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / DAY);
}

function lit(v: Cell): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  return "'" + v.replace(/'/g, "''") + "'";
}

export function tableSQL(t: TableDef): string {
  const cols = t.columns.map((c) => {
    const bits = [`${c.name} ${c.type}`];
    if (c.pk) bits.push('PRIMARY KEY');
    if (c.nullable === false) bits.push('NOT NULL');
    return '  ' + bits.join(' ');
  });
  let sql = `CREATE TABLE ${t.name} (\n${cols.join(',\n')}\n);\n`;
  const chunk = 40;
  for (let i = 0; i < t.rows.length; i += chunk) {
    const slice = t.rows.slice(i, i + chunk);
    const values = slice.map((r) => '(' + r.map(lit).join(', ') + ')').join(',\n  ');
    sql += `INSERT INTO ${t.name} (${t.columns.map((c) => c.name).join(', ')}) VALUES\n  ${values};\n`;
  }
  return sql;
}

export function datasetSQL(d: DatasetDef): string {
  return d.tables.map(tableSQL).join('\n');
}

/** Multi-statement execution: sql.js `db.run` handles a full script. */
export function splitStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}
