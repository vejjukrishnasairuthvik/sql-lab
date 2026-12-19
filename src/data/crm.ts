import { REGION_COUNTRIES } from './geo';
import { Gen, addDays, dateAt, dateTimeAt } from './sqlgen';
import type { Cell, DatasetDef, Variant } from './types';

const FIRST = ['aarav', 'priya', 'daniel', 'mei', 'sofia', 'rohit', 'hannah', 'karthik', 'amara', 'lucas', 'nisha', 'tomas', 'grace', 'aditya', 'elena', 'samuel', 'divya', 'owen', 'farah', 'vikram', 'clara', 'ibrahim', 'ananya', 'peter', 'zara', 'manoj', 'julia', 'siddharth', 'chloe', 'rahul'];
const DOMAINS = ['example.com', 'mail.test', 'inbox.example', 'corp.example'];
const REGIONS = ['APAC', 'EMEA', 'AMER', 'APAC', 'EMEA'];
const SOURCES = ['website', 'webinar', 'paid_social', 'referral', 'trade_show'];
const CAMPAIGNS: Array<[string, string]> = [
  ['Q1 Product Launch', 'email'],
  ['February Newsletter', 'email'],
  ['Trial Nurture 01', 'email'],
  ['Trial Nurture 02', 'email'],
  ['Webinar Invite — Data Ops', 'email'],
  ['Cart Recovery', 'email'],
  ['Spring Promo SMS', 'sms'],
  ['Reactivation Wave 1', 'email'],
  ['Reactivation Wave 2', 'email'],
  ['Mobile Push — Feature Drop', 'push'],
  ['Enterprise Roundup', 'email'],
  ['Draft: Q3 Preview', 'email'],
  ['Winback — Dormant 90d', 'email'],
  ['Product Update — April', 'email'],
  ['Case Study — Logistics', 'email'],
  ['Trial Nurture 03', 'email'],
  ['Event Follow-up — DataOps', 'email'],
  ['Mobile Push — Usage Tips', 'push'],
];
const URLS = ['/pricing', '/docs/quickstart', '/blog/sql-window-functions', '/demo', '/changelog', '/integrations'];
const REASONS = ['too many emails', 'no longer needed', 'content not relevant', 'other', null];


export function buildCrm(variant: Variant): DatasetDef {
  const g = new Gen(variant === 'visible' ? 314159 : 271828);
  const hidden = variant === 'hidden';
  const subscriberCount = hidden ? 72 : 64;

  // ---- subscribers -------------------------------------------------------
  const unsubscribed = new Set<number>();
  for (let i = 1; i <= subscriberCount; i++) {
    if (g.chance(hidden ? 0.24 : 0.18)) unsubscribed.add(i);
  }

  const subscriberRows: Cell[][] = [];
  const signupOf = new Map<number, string>();
  for (let i = 1; i <= subscriberCount; i++) {
    const first = FIRST[(i - 1) % FIRST.length];
    const status = unsubscribed.has(i) ? 'unsubscribed' : g.chance(0.07) ? 'bounced' : 'active';
    const signupDate = dateAt('2024-12-01', g.int(0, 180));
    signupOf.set(i, signupDate);
    const region = g.pick(REGIONS);
    const country = g.pick(REGION_COUNTRIES[region]);
    subscriberRows.push([
      i,
      `${first}${i}@${g.pick(DOMAINS)}`,
      signupDate,
      status,
      region,
      country,
      g.pick(SOURCES),
      g.int(0, 100),
    ]);
  }
  if (hidden) {
    subscriberRows.push([subscriberCount + 1, 'ghost@example.com', '2025-05-20', 'active', 'APAC', 'IN', 'website', 40]);
    subscriberRows.push([subscriberCount + 2, 'twin1@example.com', '2025-02-10', 'active', 'EMEA', 'GB', 'webinar', 70]);
    subscriberRows.push([subscriberCount + 3, 'twin1@example.com', '2025-02-10', 'active', 'EMEA', 'GB', 'webinar', 70]);
    signupOf.set(subscriberCount + 1, '2025-05-20');
    signupOf.set(subscriberCount + 2, '2025-02-10');
    signupOf.set(subscriberCount + 3, '2025-02-10');
  }

  // ---- unsubscribes: always after the signup that preceded them ----------
  const unsubscribeRows: Cell[][] = [];
  const unsubscribedOn = new Map<number, string>();
  let unsubId = 1;
  for (const sid of Array.from(unsubscribed).sort((a, b) => a - b)) {
    const at = addDays(signupOf.get(sid)!, g.int(10, 120));
    unsubscribedOn.set(sid, at);
    unsubscribeRows.push([unsubId++, sid, at, g.pick(REASONS)]);
  }

  // ---- campaigns ---------------------------------------------------------
  const campaignRows: Cell[][] = CAMPAIGNS.map((c, idx) => {
    const isDraft = c[0].startsWith('Draft');
    const rawLaunch = dateAt('2025-01-05', idx * 10 + g.int(0, 5));
    // keep every send inside the six-month window the dataset describes
    const launched = isDraft ? null : rawLaunch > '2025-06-24' ? '2025-06-24' : rawLaunch;
    return [idx + 1, c[0], c[1], launched, isDraft ? 'draft' : idx === 6 ? 'scheduled' : 'sent'];
  });
  if (hidden) {
    campaignRows.push([campaignRows.length + 1, 'Draft: Partner Co-marketing', 'email', null, 'draft']);
  }

  // ---- sends and clicks --------------------------------------------------
  const sendRows: Cell[][] = [];
  const clickRows: Cell[][] = [];
  let sendId = 1;
  let clickId = 1;

  for (const camp of campaignRows) {
    const campId = Number(camp[0]);
    const launched = camp[3] ? String(camp[3]) : null;
    if (!launched) continue;

    // only people who had signed up, and had not yet unsubscribed, can receive it
    const eligible = Array.from({ length: subscriberCount }, (_, i) => i + 1).filter((sid) => {
      const signup = signupOf.get(sid)!;
      if (signup > launched) return false;
      const unsub = unsubscribedOn.get(sid);
      // sends can land up to four days after launch, so the unsubscribe must clear that
      if (unsub && unsub <= addDays(launched, 4)) return false;
      return true;
    });
    if (!eligible.length) continue;
    const audience = Math.max(1, Math.min(eligible.length, Math.round(eligible.length * (0.45 + g.next() * 0.55))));
    const targets = g.pickMany(eligible, audience);

    for (const sid of targets) {
      const sentAt = dateTimeAt(launched, g.int(0, 4), g.int(6, 20), g.int(0, 59));
      const delivered = g.chance(0.92) ? 1 : 0;
      sendRows.push([sendId, campId, sid, sentAt, delivered]);
      if (g.chance(0.04)) {
        // duplicate export row: same campaign, subscriber and timestamp, new id
        sendRows.push([sendId + 10000, campId, sid, sentAt, delivered]);
      }
      if (delivered && g.chance(0.28)) {
        const sendHour = Number(sentAt.slice(11, 13));
        // a click always lands after the send it belongs to
        const clickHour = Math.min(23, sendHour + g.int(1, 5));
        const clickedAt = dateTimeAt(sentAt.slice(0, 10), 0, clickHour, g.int(0, 59));
        clickRows.push([clickId++, sendId, clickedAt, g.pick(URLS)]);
        if (hidden && g.chance(0.1)) {
          clickRows.push([clickId++, sendId, dateTimeAt(sentAt.slice(0, 10), 0, clickHour, g.int(0, 59)), g.pick(URLS)]);
        }
      }
      sendId++;
    }
  }

  const lastActivity = sendRows.reduce((max, r) => (String(r[3]).slice(0, 10) > max ? String(r[3]).slice(0, 10) : max), '2025-01-01');

  return {
    key: 'crm',
    label: 'CRM & Campaign Analytics',
    tagline: 'subscribers · campaigns · sends · clicks · unsubscribes',
    story:
      `A marketing cloud account (SFMC / MarTech style). ${subscriberRows.length} subscribers, ${campaignRows.length} campaigns ` +
      `(${campaignRows.filter((c) => c[4] === 'draft').length} still a draft and ` +
      `${campaignRows.filter((c) => c[4] === 'scheduled').length} scheduled, so neither has sends), ${sendRows.length} sends, ` +
      `${clickRows.length} clicks and ${unsubscribeRows.length} unsubscribes. Activity runs from January to ${lastActivity}. ` +
      `The send log carries duplicate rows, exactly like a real ESP export.`,
    tables: [
      {
        name: 'subscribers',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'email', type: 'TEXT' },
          { name: 'signup_date', type: 'TEXT' },
          { name: 'status', type: 'TEXT', note: 'active · unsubscribed · bounced' },
          { name: 'region', type: 'TEXT', note: 'APAC · EMEA · AMER' },
          { name: 'country', type: 'TEXT', note: 'always inside the row\'s region' },
          { name: 'source', type: 'TEXT' },
          { name: 'engagement_score', type: 'INTEGER', note: '0–100, recency and clicks' },
        ],
        rows: subscriberRows,
      },
      {
        name: 'campaigns',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'name', type: 'TEXT' },
          { name: 'channel', type: 'TEXT', note: 'email · sms · push' },
          { name: 'launched_at', type: 'TEXT', nullable: true },
          { name: 'status', type: 'TEXT', note: 'sent · scheduled · draft' },
        ],
        rows: campaignRows,
      },
      {
        name: 'sends',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'campaign_id', type: 'INTEGER', ref: 'campaigns.id' },
          { name: 'subscriber_id', type: 'INTEGER', ref: 'subscribers.id' },
          { name: 'sent_at', type: 'TEXT' },
          { name: 'delivered', type: 'INTEGER', note: '1 delivered, 0 bounced' },
        ],
        rows: sendRows,
      },
      {
        name: 'clicks',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'send_id', type: 'INTEGER', ref: 'sends.id' },
          { name: 'clicked_at', type: 'TEXT' },
          { name: 'url', type: 'TEXT' },
        ],
        rows: clickRows,
      },
      {
        name: 'unsubscribes',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'subscriber_id', type: 'INTEGER', ref: 'subscribers.id' },
          { name: 'unsubscribed_at', type: 'TEXT' },
          { name: 'reason', type: 'TEXT', nullable: true },
        ],
        rows: unsubscribeRows,
      },
    ],
  };
}
