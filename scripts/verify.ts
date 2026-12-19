/**
 * Verification gate for SQL Mastery Lab.
 *
 * 1. Every reference solution runs on the visible AND the hidden dataset,
 *    returns exactly the declared columns, and returns rows.
 * 2. The grader accepts each reference solution (self-check) and rejects
 *    five deliberately broken queries with the right explanation.
 * 3. The hidden dataset really is different from the visible one.
 */
import { createRequire } from 'node:module';
import initSqlJs from 'sql.js';
import type { Database, SqlJsStatic } from 'sql.js';
import { CHALLENGES, MODULES } from '../src/data/index';
import { getDataset, DATASET_META } from '../src/data/datasets';
import { buildDatabase, runQuery, guardQuery } from '../src/engine/sqlcore';
import { grade } from '../src/engine/grader';
import type { DatasetKey } from '../src/data/types';
import { CITY_COUNTRY, REGION_COUNTRIES } from '../src/data/geo';

const require = createRequire(import.meta.url);
const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');

const C = {
  green: (s: string) => `\x1b[32m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
};

let failures = 0;
function fail(msg: string) {
  failures++;
  console.log(C.red('  FAIL ') + msg);
}

async function main() {
  const SQL: SqlJsStatic = await initSqlJs({ locateFile: () => wasmPath });

  const dbs = new Map<string, Database>();
  for (const meta of DATASET_META) {
    for (const variant of ['visible', 'hidden'] as const) {
      const t0 = performance.now();
      const db = buildDatabase(SQL, getDataset(meta.key, variant));
      dbs.set(`${meta.key}:${variant}`, db);
      const ms = Math.round(performance.now() - t0);
      const count = (db.exec('SELECT COUNT(*) FROM sqlite_master WHERE type = \'table\'').at(0)?.values.at(0)?.at(0) ?? 0) as number;
      console.log(C.dim(`  seeded ${meta.key}/${variant}: ${count} tables in ${ms}ms`));
    }
  }

  console.log('\n' + C.bold('1. Reference solutions on visible + hidden data'));
  let refPass = 0;
  for (const ch of CHALLENGES) {
    const key: DatasetKey = ch.dataset;
    const visibleDb = dbs.get(`${key}:visible`)!;
    const hiddenDb = dbs.get(`${key}:hidden`)!;

    const v = runQuery(visibleDb, ch.reference);
    const h = runQuery(hiddenDb, ch.reference);
    const problems: string[] = [];

    if (!v.ok) problems.push(`visible run failed: ${v.error}`);
    if (!h.ok) problems.push(`hidden run failed: ${h.error}`);

    if (v.ok) {
      const cols = v.result.columns.map((c) => c.toLowerCase());
      const want = ch.expectedColumns.map((c) => c.toLowerCase());
      if (cols.join(',') !== want.join(',')) {
        problems.push(`declared columns [${ch.expectedColumns.join(', ')}] != actual [${v.result.columns.join(', ')}]`);
      }
      if (v.result.rows.length === 0) problems.push('visible result is empty');
    }
    if (h.ok && h.result.rows.length === 0) problems.push('hidden result is empty');

    // The grader must accept the reference against itself on both datasets.
    const report = grade({
      userSql: ch.reference,
      referenceSql: ch.reference,
      orderMatters: ch.orderMatters,
      visibleDb,
      hiddenDb,
    });
    if (!report.pass) problems.push('grader rejected its own reference solution');

    const vRows = v.ok ? v.result.rows.length : 0;
    const hRows = h.ok ? h.result.rows.length : 0;
    const vCols = v.ok ? v.result.columns.length : 0;

    if (problems.length) {
      fail(`${ch.id} ${ch.title}: ${problems.join('; ')}`);
    } else {
      refPass++;
      console.log(
        `  ${C.green('PASS')} ${ch.id.padEnd(5)} ${ch.title.padEnd(44)} ` +
          C.dim(`${vRows} visible rows / ${hRows} hidden rows, ${vCols} cols`),
      );
    }
  }
  console.log(
    `\n  ${refPass === CHALLENGES.length ? C.green(`${refPass}/${CHALLENGES.length} reference solutions pass`) : C.red(`${refPass}/${CHALLENGES.length} reference solutions pass`)}`,
  );

  console.log('\n' + C.bold('2. The grader must reject broken and cheating queries'));
  interface BrokenCase {
    name: string;
    challenge: string;
    sql: string;
    expect: string;
  }
  const broken: BrokenCase[] = [
    {
      name: 'wrong column (missing a required output column)',
      challenge: 'm1c1',
      sql: "SELECT id, name FROM products WHERE category = 'Audio' AND price > 100 ORDER BY price ASC;",
      expect: 'columns',
    },
    {
      name: 'wrong ordering (descending instead of ascending)',
      challenge: 'm1c4',
      sql: 'SELECT * FROM (SELECT id, user_id, status, total FROM orders ORDER BY total DESC, id ASC LIMIT 5 OFFSET 5) ORDER BY id ASC;',
      expect: 'order',
    },
    {
      name: 'missing the NULL edge case (= NULL instead of IS NULL)',
      challenge: 'm1c5',
      sql: 'SELECT id, name, COALESCE(referral_source, \'direct\') AS referral_source FROM users WHERE referral_source = NULL ORDER BY id ASC;',
      expect: 'rows',
    },
    {
      name: 'hardcoded answer that ignores the data',
      challenge: 'm2c1',
      sql: "SELECT 'paid' AS status, 40 AS orders, 40 AS with_ship_date;",
      expect: 'rows',
    },
    {
      name: 'syntax error',
      challenge: 'm1c3',
      sql: 'SELEC DISTINCT category FROM products ORDER BY category ASC;',
      expect: 'error',
    },
    {
      name: 'runaway recursive query with no stop condition',
      challenge: 'm4c5',
      sql: "WITH RECURSIVE days(d) AS (SELECT '2025-04-01' UNION ALL SELECT date(d, '+1 day') FROM days) SELECT d FROM days;",
      expect: 'guard',
    },
  ];

  let brokenCaught = 0;
  for (const bc of broken) {
    const ch = CHALLENGES.find((c) => c.id === bc.challenge)!;
    const key = ch.dataset;
    const visibleDb = dbs.get(`${key}:visible`)!;
    const hiddenDb = dbs.get(`${key}:hidden`)!;

    if (bc.expect === 'guard') {
      const verdict = guardQuery(bc.sql);
      if (!verdict.ok) {
        brokenCaught++;
        console.log(`  ${C.green('CAUGHT')} ${bc.name}\n          ${C.dim('-> ' + verdict.message + ': ' + verdict.hint)}`);
      } else {
        fail(`${bc.name}: guard let the query through`);
      }
      continue;
    }

    const report = grade({
      userSql: bc.sql,
      referenceSql: ch.reference,
      orderMatters: ch.orderMatters,
      visibleDb,
      hiddenDb,
    });

    const reasons = report.reasons.join(' | ').toLowerCase();
    let matched = !report.pass;
    if (bc.expect === 'columns') matched = matched && reasons.includes('column');
    if (bc.expect === 'order') matched = matched && reasons.includes('order');
    if (bc.expect === 'rows') matched = matched && (reasons.includes('row') || reasons.includes('missing'));
    if (bc.expect === 'error') matched = matched && (reasons.includes('did not run') || reasons.includes('syntax') || reasons.includes('sqlite said'));

    if (matched) {
      brokenCaught++;
      console.log(`  ${C.green('CAUGHT')} ${bc.name}\n          ${C.dim('-> ' + report.headline + ' :: ' + report.reasons[0])}`);
    } else {
      fail(`${bc.name}: grader did not reject it as expected (${report.headline} :: ${report.reasons.join(' | ')})`);
    }
  }
  console.log(
    `\n  ${brokenCaught === broken.length ? C.green(`${brokenCaught}/${broken.length} broken queries caught and explained`) : C.red(`${brokenCaught}/${broken.length} broken queries caught`)}`,
  );

  console.log('\n' + C.bold('3. Hidden dataset really differs from the visible one'));
  for (const meta of DATASET_META) {
    const vDb = dbs.get(`${meta.key}:visible`)!;
    const hDb = dbs.get(`${meta.key}:hidden`)!;
    const tables = getDataset(meta.key, 'visible').tables.map((t) => t.name);
    const diffs: string[] = [];
    for (const t of tables) {
      const vc = (vDb.exec(`SELECT COUNT(*) FROM ${t}`).at(0)?.values.at(0)?.at(0) ?? 0) as number;
      const hc = (hDb.exec(`SELECT COUNT(*) FROM ${t}`).at(0)?.values.at(0)?.at(0) ?? 0) as number;
      if (vc === hc) diffs.push(`${t} same size (${vc})`);
    }
    if (diffs.length) {
      console.log(`  ${C.yellow('NOTE')} ${meta.key}: ${diffs.join(', ')}`);
    } else {
      console.log(`  ${C.green('PASS')} ${meta.key}: every table differs in row count between visible and hidden`);
    }
  }

  console.log('\n' + C.bold('4. Curriculum integrity'));
  const curriculumProblems: string[] = [];
  const seen = new Set<string>();
  for (const m of MODULES) {
    const items = CHALLENGES.filter((c) => c.moduleId === m.id);
    if (items.length !== 5) curriculumProblems.push(`module ${m.id} has ${items.length} challenges, expected 5`);
    if (m.lesson.length < 4) curriculumProblems.push(`module ${m.id} has only ${m.lesson.length} lesson blocks`);
    if (m.pitfalls.length < 3) curriculumProblems.push(`module ${m.id} has only ${m.pitfalls.length} pitfalls`);
    if (m.dialect.length < 80) curriculumProblems.push(`module ${m.id} dialect note is too short`);
    if (!DATASET_META.some((d) => d.key === m.dataset)) curriculumProblems.push(`module ${m.id} points at an unknown dataset`);
  }
  for (const ch of CHALLENGES) {
    if (seen.has(ch.id)) curriculumProblems.push(`${ch.id} is duplicated`);
    seen.add(ch.id);
    if (!ch.prompt || ch.prompt.length < 60) curriculumProblems.push(`${ch.id} prompt is too short`);
    if (!ch.expectedColumns.length) curriculumProblems.push(`${ch.id} declares no expected columns`);
    if (ch.hints.length !== 3 || ch.hints.some((h) => !h.trim())) curriculumProblems.push(`${ch.id} needs exactly three non-empty hints`);
    if (ch.walkthrough.length < 3) curriculumProblems.push(`${ch.id} walkthrough has fewer than three lines`);
    if (ch.concept.points.length < 2) curriculumProblems.push(`${ch.id} concept card is too thin`);
    if (!ch.reference.trim().endsWith(';')) curriculumProblems.push(`${ch.id} reference SQL does not end with a semicolon`);
    if (!DATASET_META.some((d) => d.key === ch.dataset)) curriculumProblems.push(`${ch.id} points at an unknown dataset`);
  }
  if (curriculumProblems.length) {
    curriculumProblems.forEach((p) => fail(p));
  } else {
    console.log(`  ${C.green('PASS')} 6 modules x 5 challenges, all hints, walkthroughs, concept cards, lessons and dialect notes present`);
  }

  console.log('\n' + C.bold('5. Cross-field coherence in the seeded data'));
  const cityPairs = CITY_COUNTRY.map(([city, country]) => `(city = '${city}' AND country = '${country}')`).join(' OR ');
  const regionPairs = Object.entries(REGION_COUNTRIES)
    .map(([region, countries]) => `(region = '${region}' AND country IN (${countries.map((c) => `'${c}'`).join(', ')}))`)
    .join(' OR ');

  interface Invariant {
    dataset: DatasetKey;
    label: string;
    sql: string;
  }
  const invariants: Invariant[] = [
    { dataset: 'ecommerce', label: 'every city sits in the country recorded on the same row', sql: `SELECT COUNT(*) FROM users WHERE city IS NOT NULL AND NOT (${cityPairs})` },
    { dataset: 'ecommerce', label: 'a customer is never referred by a younger account', sql: 'SELECT COUNT(*) FROM users u JOIN users r ON r.id = u.referred_by_user_id WHERE r.id >= u.id' },
    { dataset: 'ecommerce', label: 'no order ships before it was created', sql: 'SELECT COUNT(*) FROM orders WHERE shipped_at IS NOT NULL AND shipped_at < created_at' },
    { dataset: 'ecommerce', label: 'only paid or shipped orders carry a ship date', sql: "SELECT COUNT(*) FROM orders WHERE shipped_at IS NOT NULL AND status NOT IN ('paid','shipped')" },
    { dataset: 'ecommerce', label: 'order totals equal the sum of their lines', sql: 'SELECT COUNT(*) FROM orders o WHERE ABS(o.total - ROUND(IFNULL((SELECT SUM(quantity * unit_price) FROM order_items oi WHERE oi.order_id = o.id), 0), 2)) > 0.011' },
    { dataset: 'ecommerce', label: 'every order line points at a real order and product', sql: 'SELECT COUNT(*) FROM order_items oi LEFT JOIN orders o ON o.id = oi.order_id LEFT JOIN products p ON p.id = oi.product_id WHERE o.id IS NULL OR p.id IS NULL' },
    { dataset: 'ecommerce', label: 'every order belongs to a real customer', sql: 'SELECT COUNT(*) FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE u.id IS NULL' },

    { dataset: 'saas', label: "every account's region matches its country", sql: `SELECT COUNT(*) FROM accounts WHERE NOT (${regionPairs})` },
    { dataset: 'saas', label: 'churn never predates signup', sql: 'SELECT COUNT(*) FROM accounts WHERE churned_at IS NOT NULL AND churned_at < created_at' },
    { dataset: 'saas', label: 'is_active and churned_at always agree', sql: 'SELECT COUNT(*) FROM accounts WHERE (is_active = 1 AND churned_at IS NOT NULL) OR (is_active = 0 AND churned_at IS NULL)' },
    { dataset: 'saas', label: 'a subscription never ends before it starts', sql: 'SELECT COUNT(*) FROM subscriptions WHERE ended_at IS NOT NULL AND ended_at < started_at' },
    { dataset: 'saas', label: 'a subscription never starts before its account existed', sql: 'SELECT COUNT(*) FROM subscriptions s JOIN accounts a ON a.id = s.account_id WHERE s.started_at < a.created_at' },
    { dataset: 'saas', label: 'subscription status and end date agree', sql: "SELECT COUNT(*) FROM subscriptions WHERE (status = 'active' AND ended_at IS NOT NULL) OR (status = 'cancelled' AND ended_at IS NULL) OR (status = 'trial' AND ended_at IS NOT NULL)" },
    { dataset: 'saas', label: 'invoices fall inside their subscription window', sql: 'SELECT COUNT(*) FROM invoices i JOIN subscriptions s ON s.id = i.subscription_id WHERE i.issued_at < s.started_at OR (s.ended_at IS NOT NULL AND i.issued_at > s.ended_at)' },
    { dataset: 'saas', label: 'paid invoices have a payment date after issue', sql: "SELECT COUNT(*) FROM invoices WHERE (paid_at IS NOT NULL AND paid_at < issued_at) OR ((status = 'paid') <> (paid_at IS NOT NULL))" },
    { dataset: 'saas', label: 'no product event predates its account', sql: 'SELECT COUNT(*) FROM product_events e JOIN accounts a ON a.id = e.account_id WHERE e.occurred_at < a.created_at' },

    { dataset: 'crm', label: "every subscriber's country sits inside its region", sql: `SELECT COUNT(*) FROM subscribers WHERE NOT (${regionPairs})` },
    { dataset: 'crm', label: 'nothing is sent before the campaign launched', sql: 'SELECT COUNT(*) FROM sends s JOIN campaigns c ON c.id = s.campaign_id WHERE c.launched_at IS NULL OR date(s.sent_at) < c.launched_at' },
    { dataset: 'crm', label: 'nobody is sent mail before they signed up', sql: 'SELECT COUNT(*) FROM sends s JOIN subscribers sub ON sub.id = s.subscriber_id WHERE date(s.sent_at) < sub.signup_date' },
    { dataset: 'crm', label: 'nobody is sent mail after they unsubscribed', sql: 'SELECT COUNT(*) FROM sends s JOIN unsubscribes u ON u.subscriber_id = s.subscriber_id WHERE date(s.sent_at) >= u.unsubscribed_at' },
    { dataset: 'crm', label: 'a click never happens before its send', sql: 'SELECT COUNT(*) FROM clicks cl JOIN sends s ON s.id = cl.send_id WHERE cl.clicked_at < s.sent_at' },
    { dataset: 'crm', label: 'nobody unsubscribes before signing up', sql: 'SELECT COUNT(*) FROM unsubscribes u JOIN subscribers s ON s.id = u.subscriber_id WHERE u.unsubscribed_at < s.signup_date' },
    { dataset: 'crm', label: 'unsubscribed status and unsubscribe rows agree', sql: "SELECT COUNT(*) FROM subscribers s WHERE s.status = 'unsubscribed' AND NOT EXISTS (SELECT 1 FROM unsubscribes u WHERE u.subscriber_id = s.id)" },
    { dataset: 'crm', label: 'no unsubscribe row for a subscriber still marked active', sql: "SELECT COUNT(*) FROM unsubscribes u JOIN subscribers s ON s.id = u.subscriber_id WHERE s.status <> 'unsubscribed'" },
  ];

  const rowCount = (db: Database, sql: string): number => {
    const res = db.exec(sql).at(0)?.values.at(0)?.at(0);
    return typeof res === 'number' ? res : Number(res ?? 0);
  };

  let invariantChecks = 0;
  for (const inv of invariants) {
    const bad: string[] = [];
    for (const variant of ['visible', 'hidden'] as const) {
      const db = dbs.get(`${inv.dataset}:${variant}`)!;
      const n = rowCount(db, inv.sql);
      if (n !== 0) bad.push(`${variant}: ${n} row(s)`);
    }
    if (bad.length) {
      fail(`${inv.dataset} - ${inv.label} (${bad.join(', ')})`);
    } else {
      invariantChecks++;
      console.log(`  ${C.green('PASS')} ${inv.dataset.padEnd(9)} ${inv.label}`);
    }
  }
  console.log(
    `\n  ${invariantChecks === invariants.length ? C.green(`${invariantChecks}/${invariants.length} coherence invariants hold on visible and hidden data`) : C.red(`${invariantChecks}/${invariants.length} coherence invariants hold`)}`,
  );

  const totalChecks = CHALLENGES.length + broken.length + 1 + invariants.length;
  const passedChecks = refPass + brokenCaught + (curriculumProblems.length === 0 ? 1 : 0) + invariantChecks;
  console.log('\n' + C.bold('Summary'));
  console.log(`  modules: ${MODULES.length}, challenges: ${CHALLENGES.length}`);
  console.log(`  reference solutions: ${refPass}/${CHALLENGES.length}`);
  console.log(`  broken queries caught: ${brokenCaught}/${broken.length}`);
  console.log(`  checks passed: ${passedChecks}/${totalChecks}`);
  console.log(`  failures: ${failures}`);

  if (failures > 0) {
    console.log('\n' + C.red('VERIFICATION FAILED'));
    process.exit(1);
  }
  console.log('\n' + C.green('VERIFICATION PASSED') + ` - ${refPass}/${CHALLENGES.length} reference solutions, ${brokenCaught}/${broken.length} broken queries caught`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
