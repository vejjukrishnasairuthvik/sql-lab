import type { Challenge } from '../challenge-types';

export const MODULE_6: Challenge[] = [
  {
    id: 'm6c1',
    moduleId: 6,
    title: 'Deduplicate the send log',
    dataset: 'crm',
    level: 'core',
    prompt:
      'The ESP export writes some send rows twice: same campaign, same subscriber, same sent_at, different id. Return every campaign with its real send count after collapsing those duplicates. Columns: campaign_id, name, sends. Order by campaign_id. Campaigns that never sent anything must appear with 0.',
    expectedColumns: ['campaign_id', 'name', 'sends'],
    ordering: 'ORDER BY campaign_id ascending',
    orderMatters: true,
    starter: 'SELECT c.id AS campaign_id, c.name, COUNT(*) AS sends\nFROM campaigns c\nLEFT JOIN sends s ON s.campaign_id = c.id\nGROUP BY c.id, c.name\n',
    reference:
      'WITH deduped AS (\n  SELECT DISTINCT campaign_id, subscriber_id, sent_at FROM sends\n)\nSELECT c.id AS campaign_id,\n       c.name,\n       COUNT(d.subscriber_id) AS sends\nFROM campaigns c\nLEFT JOIN deduped d ON d.campaign_id = c.id\nGROUP BY c.id, c.name\nORDER BY c.id ASC;',
    hints: [
      'Collapse the duplicate rows first, then count. DISTINCT on the three columns that identify a real send does that. The LEFT JOIN keeps campaigns that never sent anything.',
      'WITH deduped AS (\n  SELECT DISTINCT campaign_id, subscriber_id, sent_at FROM sends\n)\n... COUNT(d.___) AS sends',
      'WITH deduped AS (\n  SELECT DISTINCT campaign_id, subscriber_id, sent_at FROM sends\n)\nSELECT c.id AS campaign_id, c.name, COUNT(d.subscriber_id) AS sends\nFROM campaigns c\nLEFT JOIN deduped d ON d.campaign_id = c.id\nGROUP BY c.id, c.name\nORDER BY c.id ASC;\n\nCOUNT(*) would return 1 for a draft campaign that never sent, because the LEFT JOIN still emits one row. COUNT(d.subscriber_id) returns the honest 0.',
    ],
    walkthrough: [
      'The CTE dedupes on the business key: campaign, subscriber and exact send time.',
      'DISTINCT removes exact duplicates on those three columns, so a double-written row becomes one.',
      'LEFT JOIN from campaigns keeps the draft and scheduled campaigns that have no sends at all.',
      'COUNT(d.subscriber_id) returns 0 for those, where COUNT(*) would return 1.',
      'This is the standard dedupe shape: identify the business key, DISTINCT on it, then aggregate.',
    ],
    concept: {
      title: 'Deduplicate before you aggregate',
      points: [
        'Find the business key that makes a row unique. Everything else is noise.',
        'SELECT DISTINCT key columns collapses exact duplicates. ROW_NUMBER() OVER (PARTITION BY key ORDER BY id DESC) keeps the latest version when rows differ.',
        'Dedupe first, aggregate second. Aggregating then deduplicating gives wrong sums.',
      ],
      snippet: 'WITH deduped AS (\n  SELECT DISTINCT campaign_id, subscriber_id, sent_at FROM sends\n)\nSELECT campaign_id, COUNT(*) FROM deduped GROUP BY campaign_id;',
    },
  },
  {
    id: 'm6c2',
    moduleId: 6,
    title: 'Funnel conversion per campaign',
    dataset: 'crm',
    level: 'stretch',
    prompt:
      'For each campaign that actually sent, return the unique recipients, the unique recipients who clicked, and the click rate as a percentage rounded to one decimal. Columns: campaign, recipients, clickers, click_rate_pct. Order by click_rate_pct descending, then campaign name. Count people, not rows: the send log has duplicates.',
    expectedColumns: ['campaign', 'recipients', 'clickers', 'click_rate_pct'],
    ordering: 'ORDER BY click_rate_pct DESC, campaign ASC',
    orderMatters: true,
    starter: 'SELECT c.name AS campaign, COUNT(*) AS recipients\nFROM campaigns c\nJOIN sends s ON s.campaign_id = c.id\nGROUP BY c.id, c.name\n',
    reference:
      'WITH audience AS (\n  SELECT campaign_id, subscriber_id, MIN(id) AS send_id\n  FROM sends\n  GROUP BY campaign_id, subscriber_id\n)\nSELECT c.name AS campaign,\n       COUNT(DISTINCT a.subscriber_id) AS recipients,\n       COUNT(DISTINCT CASE WHEN cl.id IS NOT NULL THEN a.subscriber_id END) AS clickers,\n       ROUND(100.0 * COUNT(DISTINCT CASE WHEN cl.id IS NOT NULL THEN a.subscriber_id END)\n             / NULLIF(COUNT(DISTINCT a.subscriber_id), 0), 1) AS click_rate_pct\nFROM campaigns c\nJOIN audience a ON a.campaign_id = c.id\nLEFT JOIN clicks cl ON cl.send_id = a.send_id\nGROUP BY c.id, c.name\nORDER BY click_rate_pct DESC, campaign ASC;',
    hints: [
      'Three moving parts: one row per (campaign, subscriber) so duplicates cannot inflate the count, a LEFT JOIN to clicks so non-clickers stay, and conditional counting for clickers.',
      'COUNT(DISTINCT a.subscriber_id) AS recipients\nCOUNT(DISTINCT CASE WHEN cl.id IS NOT NULL THEN a.subscriber_id END) AS clickers',
      'WITH audience AS (\n  SELECT campaign_id, subscriber_id, MIN(id) AS send_id FROM sends GROUP BY campaign_id, subscriber_id\n)\nSELECT c.name AS campaign,\n       COUNT(DISTINCT a.subscriber_id) AS recipients,\n       COUNT(DISTINCT CASE WHEN cl.id IS NOT NULL THEN a.subscriber_id END) AS clickers,\n       ROUND(100.0 * COUNT(DISTINCT CASE WHEN cl.id IS NOT NULL THEN a.subscriber_id END)\n             / NULLIF(COUNT(DISTINCT a.subscriber_id), 0), 1) AS click_rate_pct\nFROM campaigns c JOIN audience a ON a.campaign_id = c.id\nLEFT JOIN clicks cl ON cl.send_id = a.send_id\nGROUP BY c.id, c.name\nORDER BY click_rate_pct DESC, campaign ASC;\n\nJoining sends to clicks without collapsing first multiplies a recipient by their number of clicks, which inflates both sides and quietly changes the rate.',
    ],
    walkthrough: [
      'The audience CTE collapses the send log to one row per campaign and subscriber, keeping the lowest send id as the representative.',
      'LEFT JOIN clicks keeps recipients who never clicked; their click columns come back NULL.',
      'COUNT(DISTINCT subscriber_id) counts people, not send rows.',
      'The CASE inside COUNT(DISTINCT ...) counts only the recipients with a click.',
      'NULLIF guards the division, and 100.0 keeps it in floating point.',
      'Only campaigns with at least one send appear, because the JOIN to audience is inner. Draft campaigns have no audience and drop out.',
    ],
    concept: {
      title: 'Funnels are counts of distinct people',
      points: [
        'Each funnel step counts entities (users, subscribers, sessions), not events. Use COUNT(DISTINCT entity_id).',
        'Collapse the many-side before joining, or one person with five clicks looks like five people.',
        'The denominator must be the previous step, not the total population. Guard it with NULLIF.',
      ],
      snippet: 'COUNT(DISTINCT recipient_id) AS step_1,\nCOUNT(DISTINCT CASE WHEN clicked THEN recipient_id END) AS step_2',
    },
  },
  {
    id: 'm6c3',
    moduleId: 6,
    title: 'Signup cohort retention',
    dataset: 'crm',
    level: 'stretch',
    prompt:
      'Group subscribers by signup month. For each cohort return the cohort month, the number of subscribers, and how many of them clicked at least once within 30 days of signing up. Columns: cohort_month, subscribers, clicked_within_30d. Order by cohort_month.',
    expectedColumns: ['cohort_month', 'subscribers', 'clicked_within_30d'],
    ordering: 'ORDER BY cohort_month ascending',
    orderMatters: true,
    starter: "WITH cohort AS (\n  SELECT id, signup_date, strftime('%Y-%m', signup_date) AS cohort_month\n  FROM subscribers\n)\nSELECT cohort_month, COUNT(*) AS subscribers\nFROM cohort\nGROUP BY cohort_month\n",
    reference:
      "WITH cohort AS (\n  SELECT id, signup_date, strftime('%Y-%m', signup_date) AS cohort_month\n  FROM subscribers\n),\nfirst_click AS (\n  SELECT c.id, MIN(date(cl.clicked_at)) AS first_click_day\n  FROM cohort c\n  JOIN sends s ON s.subscriber_id = c.id\n  JOIN clicks cl ON cl.send_id = s.id\n  GROUP BY c.id\n)\nSELECT c.cohort_month,\n       COUNT(*) AS subscribers,\n       COUNT(fc.first_click_day) AS clicked_within_30d\nFROM cohort c\nLEFT JOIN first_click fc\n       ON fc.id = c.id\n      AND fc.first_click_day >= c.signup_date\n      AND julianday(fc.first_click_day) - julianday(c.signup_date) <= 30\nGROUP BY c.cohort_month\nORDER BY c.cohort_month ASC;",
    hints: [
      'Two CTEs: one for each subscriber with their signup month, one for their first ever click. Then LEFT JOIN and count the ones whose first click landed within 30 days of signup.',
      'AND julianday(fc.first_click_day) - julianday(c.signup_date) <= ___\n\n... COUNT(fc.first_click_day) AS clicked_within_30d',
      "WITH cohort AS (\n  SELECT id, signup_date, strftime('%Y-%m', signup_date) AS cohort_month FROM subscribers\n),\nfirst_click AS (\n  SELECT c.id, MIN(date(cl.clicked_at)) AS first_click_day\n  FROM cohort c JOIN sends s ON s.subscriber_id = c.id JOIN clicks cl ON cl.send_id = s.id\n  GROUP BY c.id\n)\nSELECT c.cohort_month, COUNT(*) AS subscribers,\n       COUNT(fc.first_click_day) AS clicked_within_30d\nFROM cohort c\nLEFT JOIN first_click fc ON fc.id = c.id\n  AND fc.first_click_day >= c.signup_date\n  AND julianday(fc.first_click_day) - julianday(c.signup_date) <= 30\nGROUP BY c.cohort_month ORDER BY c.cohort_month;\n\nPutting the date test in the ON clause keeps the subscriber in the cohort even when the click was too late. In WHERE it would delete them from the denominator.",
    ],
    walkthrough: [
      'cohort assigns every subscriber a signup month, which is their cohort.',
      'first_click finds the earliest click per subscriber across all their sends.',
      'The LEFT JOIN keeps every subscriber, including those who never clicked.',
      'The ON-clause date test only attaches the click when it is both after signup and within 30 days.',
      'COUNT(fc.first_click_day) counts non-NULL matches, which is the retained count; the cohort size stays COUNT(*).',
      'julianday() converts a date to a number of days, which is how SQLite does date arithmetic.',
    ],
    concept: {
      title: 'Cohorts compare like with like',
      points: [
        'A cohort is a group defined by when it started: signup month, first purchase month, first login.',
        'Retention is measured inside the cohort, so the denominator is the cohort size, never the whole user base.',
        'Date arithmetic differs by dialect: julianday() in SQLite, date_part / INTERVAL in PostgreSQL, DATEDIFF in T-SQL.',
      ],
      snippet: "strftime('%Y-%m', signup_date) AS cohort_month",
    },
  },
  {
    id: 'm6c4',
    moduleId: 6,
    title: 'At-risk actives',
    dataset: 'crm',
    level: 'core',
    prompt:
      "Subscribers still marked active who have not clicked anything since 2025-05-01. Return id, email and engagement_score, lowest score first, then id. Use NOT EXISTS.",
    expectedColumns: ['id', 'email', 'engagement_score'],
    ordering: 'ORDER BY engagement_score ASC, id ASC',
    orderMatters: true,
    starter: 'SELECT s.id, s.email, s.engagement_score\nFROM subscribers s\nWHERE s.status = \'active\'\n',
    reference:
      "SELECT s.id, s.email, s.engagement_score\nFROM subscribers s\nWHERE s.status = 'active'\n  AND NOT EXISTS (\n    SELECT 1\n    FROM sends se\n    JOIN clicks cl ON cl.send_id = se.id\n    WHERE se.subscriber_id = s.id\n      AND date(cl.clicked_at) >= '2025-05-01'\n  )\nORDER BY s.engagement_score ASC, s.id ASC;",
    hints: [
      'Two conditions: the subscriber is active, and no recent click exists. The second one is a correlated NOT EXISTS that walks sends to clicks for that subscriber.',
      "NOT EXISTS (\n  SELECT 1 FROM sends se JOIN clicks cl ON cl.send_id = se.id\n  WHERE se.subscriber_id = s.___ AND date(cl.clicked_at) >= '___'\n)",
      "SELECT s.id, s.email, s.engagement_score\nFROM subscribers s\nWHERE s.status = 'active'\n  AND NOT EXISTS (\n    SELECT 1 FROM sends se JOIN clicks cl ON cl.send_id = se.id\n    WHERE se.subscriber_id = s.id AND date(cl.clicked_at) >= '2025-05-01'\n  )\nORDER BY s.engagement_score ASC, s.id ASC;\n\nSubscribers with no sends at all also satisfy NOT EXISTS, which is correct here: they are not clicking either. A LEFT JOIN version needs care with the date condition in the ON clause.",
    ],
    walkthrough: [
      "status = 'active' excludes people who already unsubscribed or bounced.",
      'The correlated subquery joins each subscriber\'s sends to their clicks and keeps only clicks after 2025-05-01.',
      'NOT EXISTS keeps the subscribers for whom that subquery returns nothing.',
      'date() strips the time so the comparison is day-level, not timestamp-level.',
      'ORDER BY engagement_score ASC puts the least engaged at the top, which is the call list.',
    ],
    concept: {
      title: 'Defining churn as a negative condition',
      points: [
        '"Has not done X since Y" is a NOT EXISTS, not a comparison on a column.',
        'Watch the boundary: >= and > give different answers on the boundary day. Say which one you mean.',
        'Subscribers with zero sends also have zero recent clicks. Decide explicitly whether they belong in the segment.',
      ],
      snippet: 'AND NOT EXISTS (SELECT 1 FROM events e WHERE e.user_id = u.id AND e.ts >= cutoff)',
    },
  },
  {
    id: 'm6c5',
    moduleId: 6,
    title: 'Segmentation: high volume, zero clicks',
    dataset: 'crm',
    level: 'stretch',
    prompt:
      "Build a re-engagement segment: active subscribers who received at least 3 sends since 2025-05-01 and clicked none of them. Return id, email and sends, most sends first, then id. Columns: id, email, sends.",
    expectedColumns: ['id', 'email', 'sends'],
    ordering: 'ORDER BY sends DESC, id ASC',
    orderMatters: true,
    starter: 'WITH window_activity AS (\n  SELECT s.subscriber_id, COUNT(DISTINCT s.id) AS sends, COUNT(DISTINCT cl.id) AS clicks\n  FROM sends s\n  LEFT JOIN clicks cl ON cl.send_id = s.id\n  WHERE date(s.sent_at) >= \'2025-05-01\'\n  GROUP BY s.subscriber_id\n)\nSELECT sub.id, sub.email, w.sends\nFROM subscribers sub\nJOIN window_activity w ON w.subscriber_id = sub.id\n',
    reference:
      "WITH window_activity AS (\n  SELECT s.subscriber_id,\n         COUNT(DISTINCT s.campaign_id || '|' || s.sent_at) AS sends,\n         COUNT(DISTINCT cl.id) AS clicks\n  FROM sends s\n  LEFT JOIN clicks cl ON cl.send_id = s.id\n  WHERE date(s.sent_at) >= '2025-05-01'\n  GROUP BY s.subscriber_id\n)\nSELECT sub.id, sub.email, w.sends\nFROM subscribers sub\nJOIN window_activity w ON w.subscriber_id = sub.id\nWHERE sub.status = 'active'\n  AND w.sends >= 3\n  AND w.clicks = 0\nORDER BY w.sends DESC, sub.id ASC;",
    hints: [
      'One CTE per subscriber: how many distinct sends since the cutoff, and how many distinct clicks. Then filter active, sends >= 3, clicks = 0.',
      "WHERE sub.status = 'active' AND w.sends >= ___ AND w.clicks = ___",
      "WITH window_activity AS (\n  SELECT s.subscriber_id,\n         COUNT(DISTINCT s.campaign_id || '|' || s.sent_at) AS sends,\n         COUNT(DISTINCT cl.id) AS clicks\n  FROM sends s LEFT JOIN clicks cl ON cl.send_id = s.id\n  WHERE date(s.sent_at) >= '2025-05-01'\n  GROUP BY s.subscriber_id\n)\nSELECT sub.id, sub.email, w.sends\nFROM subscribers sub JOIN window_activity w ON w.subscriber_id = sub.id\nWHERE sub.status = 'active' AND w.sends >= 3 AND w.clicks = 0\nORDER BY w.sends DESC, sub.id ASC;\n\nThe concatenation makes the dedupe key explicit: the same campaign sent at the same timestamp twice is one send, not two.",
    ],
    walkthrough: [
      'The CTE groups the send log by subscriber, restricted to the window.',
      "COUNT(DISTINCT campaign_id || '|' || sent_at) counts real sends and ignores duplicate export rows.",
      'COUNT(DISTINCT cl.id) counts clicks; the LEFT JOIN keeps non-clickers so their count is 0 rather than missing.',
      'The outer query joins back to subscribers for the status filter and the email.',
      'Both conditions matter: high volume with zero clicks is the classic "deliverability or relevance" segment.',
    ],
    concept: {
      title: 'Segments are WHERE clauses over aggregates',
      points: [
        'Build the per-entity metrics in a CTE, then filter them like any other column.',
        'COUNT(DISTINCT key) makes the metric immune to duplicate source rows.',
        'A segment definition belongs in SQL, not in a spreadsheet: it is testable, repeatable and auditable.',
      ],
      snippet: "COUNT(DISTINCT campaign_id || '|' || sent_at) AS sends",
    },
  },
];
