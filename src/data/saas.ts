import { ALL_COUNTRIES, regionOf } from './geo';
import { Gen, addDays, dateAt, dateTimeAt, daysBetween } from './sqlgen';
import type { Cell, DatasetDef, Variant } from './types';

const COMPANIES = [
  'Northwind Logistics', 'Brightline Health', 'Cobalt Retail', 'Delta Analytics', 'Evergreen Foods',
  'Foxglove Media', 'Granite Insurance', 'Harbor Fintech', 'Ironclad Security', 'Juniper Travel',
  'Kestrel Robotics', 'Larkspur Legal', 'Meridian Energy', 'Nimbus Education', 'Oakfield Property',
  'Pinecrest Pharma', 'Quarry Manufacturing', 'Redwood Cloud', 'Silverline Telecom', 'Trellis Agritech',
  'Umbra Studios', 'Vantage Freight', 'Willow Care', 'Xenon Payments', 'Yarrow Design',
  'Zephyr Mobility',
];
const INDUSTRIES = ['Logistics', 'Healthcare', 'Retail', 'Analytics', 'Food', 'Media', 'Insurance', 'Fintech', 'Security', 'Travel'];
const COUNTRIES = ALL_COUNTRIES;

const PLANS: Array<[string, number, string]> = [
  ['Starter', 29.0, 'starter'],
  ['Team', 99.0, 'growth'],
  ['Growth', 249.0, 'growth'],
  ['Business', 499.0, 'scale'],
  ['Enterprise', 1299.0, 'scale'],
];

const EVENT_TYPES = ['login', 'dashboard_view', 'api_call', 'export', 'invite'];

function maxISO(a: string, b: string): string {
  return a >= b ? a : b;
}
function minISO(a: string, b: string): string {
  return a <= b ? a : b;
}
const INVOICE_STATUS = ['paid', 'paid', 'paid', 'paid', 'failed', 'open'];

export function buildSaas(variant: Variant): DatasetDef {
  const g = new Gen(variant === 'visible' ? 550112 : 990417);
  const hidden = variant === 'hidden';
  const accountCount = hidden ? 26 : 24;

  const accountRows: Cell[][] = [];
  for (let i = 1; i <= accountCount; i++) {
    const company = COMPANIES[(i - 1) % COMPANIES.length];
    const churned = g.chance(hidden ? 0.3 : 0.22);
    const createdAt = dateAt('2024-10-01', g.int(0, 210));
    // churn can never predate signup, and never runs past the data window
    const churnOffset = g.int(45, 200);
    const churnedAt = churned ? minISO(addDays(createdAt, churnOffset), '2025-06-20') : null;
    const country = g.pick(COUNTRIES);
    accountRows.push([
      i,
      company,
      g.pick(INDUSTRIES),
      country,
      regionOf(country),
      createdAt,
      churned ? 0 : 1,
      churnedAt,
      g.int(3, 220),
    ]);
  }
  if (hidden) {
    accountRows.push([accountCount + 1, 'Ghost Industries', 'Retail', 'IN', 'APAC', '2025-01-20', 1, null, 12]);
  }

  const planRows: Cell[][] = PLANS.map((p, idx) => [idx + 1, p[0], p[1], p[2]]);
  if (hidden) planRows.push([6, 'Legacy Lite', 15.0, 'starter']);

  const subRows: Cell[][] = [];
  const invoiceRows: Cell[][] = [];
  const eventRows: Cell[][] = [];
  let subId = 1;
  let invoiceId = 1;
  let eventId = 1;

  for (let acc = 1; acc <= accountCount; acc++) {
    // every 9th account never converted: no subscription, no invoice, no events
    if (acc % 9 === 0) continue;
    const account = accountRows[acc - 1];
    const created = String(account[4]);
    const churnedAt = account[6] ? String(account[6]) : null;
    const subCount = g.int(1, 3);
    let cursor = addDays(created, g.int(0, 20));
    for (let s = 0; s < subCount; s++) {
      const planIdx = g.int(1, PLANS.length);
      const planPrice = PLANS[planIdx - 1][1];
      const seats = g.int(3, 60);
      // every 7th subscription bills the flat plan price, which creates real mrr ties
      const mrr = acc % 7 === 0 ? planPrice : Math.round(planPrice * (1 + seats / 120) * 100) / 100;
      const isLast = s === subCount - 1;
      const startedAt = cursor;
      let endedAt: Cell = null;
      let status: string;
      if (isLast && churnedAt) {
        // a subscription always runs at least a month before it ends
        endedAt = maxISO(churnedAt, addDays(startedAt, 30));
        status = 'cancelled';
      } else if (isLast && g.chance(0.18)) {
        status = 'trial';
      } else if (!isLast) {
        endedAt = addDays(startedAt, g.int(45, 120));
        status = 'cancelled';
      } else {
        status = 'active';
      }
      subRows.push([subId, acc, planIdx, startedAt, endedAt, status, mrr]);

      // monthly invoices while the subscription ran
      const spanEnd = endedAt ?? '2025-06-30';
      let invoiceDay = startedAt;
      let guard = 0;
      while (invoiceDay <= spanEnd && guard++ < 10) {
        const st = g.pick(INVOICE_STATUS);
        invoiceRows.push([
          invoiceId++,
          acc,
          subId,
          invoiceDay,
          mrr,
          st,
          st === 'paid' ? addDays(invoiceDay, g.int(0, 6)) : null,
        ]);
        invoiceDay = addDays(invoiceDay, 30);
      }
      cursor = endedAt ? addDays(String(endedAt), g.int(0, 25)) : '2026-01-01';
      subId++;
    }

    const eventCount = g.chance(hidden ? 0.2 : 0.12) ? 0 : g.int(4, 16);
    // an account cannot fire product events before it existed
    const eventSpan = Math.max(1, Math.min(180, daysBetween(created, '2025-06-30')));
    for (let e = 0; e < eventCount; e++) {
      const offset = g.int(0, eventSpan);
      eventRows.push([
        eventId++,
        acc,
        g.pick(EVENT_TYPES),
        dateTimeAt(addDays(created, offset), 0, g.int(0, 23), g.int(0, 59)),
        g.chance(0.2) ? null : g.int(1, 40),
      ]);
    }
  }

  if (hidden) {
    // duplicate event rows: same account, type, timestamp, different id
    const dupSource = eventRows[3];
    eventRows.push([eventId++, dupSource[1], dupSource[2], dupSource[3], dupSource[4]]);
    eventRows.push([eventId++, dupSource[1], dupSource[2], dupSource[3], dupSource[4]]);
    // tie: two subscriptions on the same plan with identical mrr,
    // both starting no earlier than the account that holds them
    const tieStart = (acc: number) => {
      const created = String(accountRows[acc - 1][5]);
      return created > '2025-02-01' ? created : '2025-02-01';
    };
    subRows.push([subId++, 2, 3, tieStart(2), null, 'active', 249.0]);
    subRows.push([subId++, 5, 3, tieStart(5), null, 'active', 249.0]);
  }

  return {
    key: 'saas',
    label: 'SaaS Subscriptions & Events',
    tagline: 'accounts · plans · subscriptions · product_events · invoices',
    story:
      `A B2B analytics product. ${accountRows.length} accounts on ${planRows.length} plans, ${subRows.length} subscriptions ` +
      `(upgrades create a new subscription and cancel the old one), ${eventRows.length} product events and ` +
      `${invoiceRows.length} invoices. Some accounts churned, some run trials, some never used the product at all.`,
    tables: [
      {
        name: 'accounts',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'company', type: 'TEXT' },
          { name: 'industry', type: 'TEXT' },
          { name: 'country', type: 'TEXT' },
          { name: 'region', type: 'TEXT', note: 'derived from the country: APAC · EMEA · AMER' },
          { name: 'created_at', type: 'TEXT' },
          { name: 'is_active', type: 'INTEGER' },
          { name: 'churned_at', type: 'TEXT', nullable: true },
          { name: 'seats', type: 'INTEGER' },
        ],
        rows: accountRows,
      },
      {
        name: 'plans',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'name', type: 'TEXT' },
          { name: 'monthly_price', type: 'REAL' },
          { name: 'tier', type: 'TEXT', note: 'starter · growth · scale' },
        ],
        rows: planRows,
      },
      {
        name: 'subscriptions',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'account_id', type: 'INTEGER', ref: 'accounts.id' },
          { name: 'plan_id', type: 'INTEGER', ref: 'plans.id' },
          { name: 'started_at', type: 'TEXT' },
          { name: 'ended_at', type: 'TEXT', nullable: true },
          { name: 'status', type: 'TEXT', note: 'active · cancelled · trial' },
          { name: 'mrr', type: 'REAL' },
        ],
        rows: subRows,
      },
      {
        name: 'product_events',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'account_id', type: 'INTEGER', ref: 'accounts.id' },
          { name: 'event_type', type: 'TEXT', note: 'login · dashboard_view · api_call · export · invite' },
          { name: 'occurred_at', type: 'TEXT' },
          { name: 'seat_id', type: 'INTEGER', nullable: true },
        ],
        rows: eventRows,
      },
      {
        name: 'invoices',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'account_id', type: 'INTEGER', ref: 'accounts.id' },
          { name: 'subscription_id', type: 'INTEGER', ref: 'subscriptions.id' },
          { name: 'issued_at', type: 'TEXT' },
          { name: 'amount', type: 'REAL' },
          { name: 'status', type: 'TEXT', note: 'paid · failed · open' },
          { name: 'paid_at', type: 'TEXT', nullable: true },
        ],
        rows: invoiceRows,
      },
    ],
  };
}
