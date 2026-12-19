import type { Challenge } from '../challenge-types';

export const MODULE_5: Challenge[] = [
  {
    id: 'm5c1',
    moduleId: 5,
    title: 'Latest subscription per account',
    dataset: 'saas',
    level: 'core',
    prompt:
      'Return one row per account: its most recent subscription. Columns: account_id, subscription_id, plan_id, started_at, ordered by account_id. When two subscriptions start on the same day, the higher id wins.',
    expectedColumns: ['account_id', 'subscription_id', 'plan_id', 'started_at'],
    ordering: 'ORDER BY account_id ascending',
    orderMatters: true,
    starter: 'WITH ranked AS (\n  SELECT s.*, ROW_NUMBER() OVER (PARTITION BY s.account_id ORDER BY s.started_at DESC) AS rn\n  FROM subscriptions s\n)\nSELECT account_id, id AS subscription_id, plan_id, started_at\nFROM ranked\n',
    reference:
      'WITH ranked AS (\n  SELECT s.id, s.account_id, s.plan_id, s.started_at,\n         ROW_NUMBER() OVER (PARTITION BY s.account_id ORDER BY s.started_at DESC, s.id DESC) AS rn\n  FROM subscriptions s\n)\nSELECT account_id, id AS subscription_id, plan_id, started_at\nFROM ranked\nWHERE rn = 1\nORDER BY account_id ASC;',
    hints: [
      'Number the subscriptions inside each account, newest first, then keep number 1. ROW_NUMBER with PARTITION BY account_id does the numbering.',
      'ROW_NUMBER() OVER (PARTITION BY account_id ORDER BY started_at DESC, id DESC) AS rn\n... WHERE rn = ___',
      'WITH ranked AS (\n  SELECT s.id, s.account_id, s.plan_id, s.started_at,\n         ROW_NUMBER() OVER (PARTITION BY s.account_id ORDER BY s.started_at DESC, s.id DESC) AS rn\n  FROM subscriptions s\n)\nSELECT account_id, id AS subscription_id, plan_id, started_at\nFROM ranked WHERE rn = 1 ORDER BY account_id;\n\nYou cannot filter on rn in the same SELECT that defines it, because window functions are computed after WHERE. That is why the CTE exists.',
    ],
    walkthrough: [
      'PARTITION BY account_id restarts the numbering for each account.',
      'ORDER BY started_at DESC, id DESC decides which row is number 1: newest start, and the higher id breaks a same-day tie.',
      'The outer query keeps only rn = 1, one row per account.',
      'The CTE is required: WHERE cannot reference a window function alias directly.',
      'This is the canonical top-N-per-group pattern and it shows up in almost every product analytics query.',
    ],
    concept: {
      title: 'Window functions do not collapse rows',
      points: [
        'An aggregate collapses a group to one row. A window function adds a value to every row while keeping the row.',
        'PARTITION BY defines the group; ORDER BY inside OVER defines the sequence within it.',
        'Window functions are evaluated after WHERE and GROUP BY, so filtering on their result needs a subquery or CTE.',
      ],
      snippet: 'ROW_NUMBER() OVER (PARTITION BY account_id ORDER BY started_at DESC) AS rn',
    },
  },
  {
    id: 'm5c2',
    moduleId: 5,
    title: 'RANK vs DENSE_RANK',
    dataset: 'saas',
    level: 'core',
    prompt:
      'Rank every subscription by mrr, highest first. Return id, account_id, mrr, rnk and dense_rnk, ordered by mrr descending then id. Ties share a rank, and the two columns must show the difference.',
    expectedColumns: ['id', 'account_id', 'mrr', 'rnk', 'dense_rnk'],
    ordering: 'ORDER BY mrr DESC, id ASC',
    orderMatters: true,
    starter: 'SELECT id, account_id, mrr,\n       RANK() OVER (ORDER BY mrr DESC) AS rnk\nFROM subscriptions\n',
    reference:
      'SELECT id, account_id, mrr,\n       RANK() OVER (ORDER BY mrr DESC) AS rnk,\n       DENSE_RANK() OVER (ORDER BY mrr DESC) AS dense_rnk\nFROM subscriptions\nORDER BY mrr DESC, id ASC;',
    hints: [
      'Both functions rank by mrr descending. RANK leaves a gap after a tie (1, 1, 3); DENSE_RANK does not (1, 1, 2). Write both columns and look at the tie rows.',
      'RANK() OVER (ORDER BY mrr DESC) AS rnk,\nDENSE_RANK() OVER (ORDER BY mrr DESC) AS dense_rnk',
      'SELECT id, account_id, mrr,\n       RANK() OVER (ORDER BY mrr DESC) AS rnk,\n       DENSE_RANK() OVER (ORDER BY mrr DESC) AS dense_rnk\nFROM subscriptions\nORDER BY mrr DESC, id ASC;\n\nA third option, ROW_NUMBER, never ties: it would give 1, 2, 3 and pick a winner arbitrarily among equal mrr values.',
    ],
    walkthrough: [
      'RANK() OVER (ORDER BY mrr DESC) assigns 1 to the highest mrr and repeats the same number for ties, then skips.',
      'DENSE_RANK() repeats the number for ties but never skips.',
      'ROW_NUMBER() would number every row uniquely, which hides that two rows are equal.',
      'The outer ORDER BY mrr DESC, id ASC gives a deterministic display order for the grader.',
      'Choose per question: RANK for leaderboards with gaps, DENSE_RANK for "how many distinct levels", ROW_NUMBER for picking exactly one row.',
    ],
    concept: {
      title: 'Three ranking functions',
      points: [
        'ROW_NUMBER: 1, 2, 3, 4. Always unique, ties broken arbitrarily unless you add a tie-breaker.',
        'RANK: 1, 1, 3, 4. Ties share a rank, then it jumps.',
        'DENSE_RANK: 1, 1, 2, 3. Ties share a rank, no gaps.',
      ],
      snippet: 'RANK()       OVER (ORDER BY mrr DESC) AS rnk,\nDENSE_RANK() OVER (ORDER BY mrr DESC) AS dense_rnk',
    },
  },
  {
    id: 'm5c3',
    moduleId: 5,
    title: 'Share of activity inside each account',
    dataset: 'saas',
    level: 'stretch',
    prompt:
      "For every account and event type, return the event count and that type's percentage of the account's total events, rounded to one decimal. Columns: account_id, event_type, events, pct_of_account. Order by account_id, then events descending, then event_type.",
    expectedColumns: ['account_id', 'event_type', 'events', 'pct_of_account'],
    ordering: 'ORDER BY account_id, events DESC, event_type ASC',
    orderMatters: true,
    starter: 'SELECT account_id, event_type, COUNT(*) AS events\nFROM product_events\nGROUP BY account_id, event_type\n',
    reference:
      'SELECT account_id,\n       event_type,\n       COUNT(*) AS events,\n       ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY account_id), 1) AS pct_of_account\nFROM product_events\nGROUP BY account_id, event_type\nORDER BY account_id ASC, events DESC, event_type ASC;',
    hints: [
      'You are grouping by account and event type, but the denominator is the account total. A window SUM over the grouped rows gives you that total without a second query.',
      'SUM(COUNT(*)) OVER (PARTITION BY account_id)',
      'SELECT account_id, event_type, COUNT(*) AS events,\n       ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (PARTITION BY account_id), 1) AS pct_of_account\nFROM product_events\nGROUP BY account_id, event_type\nORDER BY account_id ASC, events DESC, event_type ASC;\n\nSUM(COUNT(*)) OVER (...) looks odd but is legal: the GROUP BY collapses rows first, then the window sums the collapsed counts across the partition.',
    ],
    walkthrough: [
      'GROUP BY account_id, event_type produces one row per pair with its count.',
      'SUM(COUNT(*)) OVER (PARTITION BY account_id) sums those counts within the account, giving the account total on every row.',
      'Dividing the row count by that total gives the share; 100.0 forces floating point.',
      'Window functions run after GROUP BY, which is why an aggregate can appear inside a window here.',
      'This is the pattern for any "share of parent total" metric: category share of revenue, event share of traffic, spend share of budget.',
    ],
    concept: {
      title: 'Window over an aggregate',
      points: [
        'A window function can take an aggregate as its argument: SUM(COUNT(*)) OVER (...) means "sum the group counts".',
        'The GROUP BY runs first, the window runs on the grouped result.',
        'PARTITION BY is not GROUP BY: it does not collapse rows, it repeats the total alongside them.',
      ],
      snippet: 'COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (PARTITION BY account_id)',
    },
  },
  {
    id: 'm5c4',
    moduleId: 5,
    title: 'Month over month with LAG',
    dataset: 'saas',
    level: 'core',
    prompt:
      'For paid invoices only, return the month (YYYY-MM), the amount billed rounded to 2 decimals, the previous month in the same column shape, and the change. Columns: month, billed, prev_month_billed, change. Order by month. The first month has no previous value.',
    expectedColumns: ['month', 'billed', 'prev_month_billed', 'change'],
    ordering: 'ORDER BY month ascending',
    orderMatters: true,
    starter: "WITH monthly AS (\n  SELECT strftime('%Y-%m', issued_at) AS month, SUM(amount) AS billed\n  FROM invoices\n  WHERE status = 'paid'\n  GROUP BY month\n)\nSELECT month, billed\nFROM monthly\n",
    reference:
      "WITH monthly AS (\n  SELECT strftime('%Y-%m', issued_at) AS month, SUM(amount) AS billed\n  FROM invoices\n  WHERE status = 'paid'\n  GROUP BY month\n)\nSELECT month,\n       ROUND(billed, 2) AS billed,\n       ROUND(LAG(billed) OVER (ORDER BY month), 2) AS prev_month_billed,\n       ROUND(billed - LAG(billed) OVER (ORDER BY month), 2) AS change\nFROM monthly\nORDER BY month ASC;",
    hints: [
      'LAG looks at the previous row in the window order. Aggregate to months first, then apply LAG to that result.',
      'LAG(billed) OVER (ORDER BY month)\n... ROUND(billed - LAG(billed) OVER (ORDER BY month), 2) AS change',
      "WITH monthly AS (\n  SELECT strftime('%Y-%m', issued_at) AS month, SUM(amount) AS billed\n  FROM invoices WHERE status = 'paid' GROUP BY month\n)\nSELECT month, ROUND(billed, 2) AS billed,\n       ROUND(LAG(billed) OVER (ORDER BY month), 2) AS prev_month_billed,\n       ROUND(billed - LAG(billed) OVER (ORDER BY month), 2) AS change\nFROM monthly ORDER BY month;\n\nThe first row's prev_month_billed is NULL, and NULL propagates into change. That is correct: there is no previous month. COALESCE would hide it.",
    ],
    walkthrough: [
      'The CTE aggregates paid invoices to one row per month.',
      'LAG(billed) OVER (ORDER BY month) fetches the previous row\'s billed value.',
      'Subtracting gives the month-over-month change; the first row is NULL because nothing precedes it.',
      'LAG(col, 1) is the default offset; LAG(col, 3) looks three rows back, which is how quarter-over-quarter works.',
      'LEAD is the same idea looking forward.',
    ],
    concept: {
      title: 'LAG and LEAD',
      points: [
        'LAG(col, n) reads the value n rows before the current row in the window order; LEAD reads forward.',
        'The first n rows get NULL. That is a signal, not a bug.',
        'LAG cannot see rows that do not exist: if a month has no invoices, it is missing entirely, and you need a date spine to fill the gap.',
      ],
      snippet: 'LAG(billed) OVER (ORDER BY month) AS prev_month',
    },
  },
  {
    id: 'm5c5',
    moduleId: 5,
    title: 'Running total and 7-day moving average',
    dataset: 'saas',
    level: 'stretch',
    prompt:
      'For each day that had product events, return the day, that day\'s events, a running total of events up to that day, and a 7-day moving average of daily events rounded to 2 decimals. Columns: day, events, running_total, moving_avg_7d. Order by day.',
    expectedColumns: ['day', 'events', 'running_total', 'moving_avg_7d'],
    ordering: 'ORDER BY day ascending',
    orderMatters: true,
    starter: 'WITH daily AS (\n  SELECT date(occurred_at) AS day, COUNT(*) AS events\n  FROM product_events\n  GROUP BY day\n)\nSELECT day, events\nFROM daily\n',
    reference:
      'WITH daily AS (\n  SELECT date(occurred_at) AS day, COUNT(*) AS events\n  FROM product_events\n  GROUP BY day\n)\nSELECT day,\n       events,\n       SUM(events) OVER (ORDER BY day ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total,\n       ROUND(AVG(events) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 2) AS moving_avg_7d\nFROM daily\nORDER BY day ASC;',
    hints: [
      'A running total is a window SUM that starts at the first row and ends at the current one. A moving average is a window AVG over the last seven rows, including today.',
      'SUM(events) OVER (ORDER BY day ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)\nAVG(events) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW)',
      'WITH daily AS (\n  SELECT date(occurred_at) AS day, COUNT(*) AS events FROM product_events GROUP BY day\n)\nSELECT day, events,\n  SUM(events) OVER (ORDER BY day ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total,\n  ROUND(AVG(events) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 2) AS moving_avg_7d\nFROM daily ORDER BY day;\n\nNote the moving average is over the last 7 rows that exist, not the last 7 calendar days, because quiet days have no row at all. Joining to a date spine fixes that.',
    ],
    walkthrough: [
      'The CTE collapses the event log to one row per day.',
      'ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW makes SUM accumulate from the first day.',
      'ROWS BETWEEN 6 PRECEDING AND CURRENT ROW makes AVG cover the last seven rows, including the current one.',
      'AVG divides by the number of rows actually in the frame, which is why the first day\'s average is just that day.',
      'Because the CTE only has days with events, "seven rows" is not "seven days". A date spine plus LEFT JOIN makes them the same thing.',
    ],
    concept: {
      title: 'Window frames',
      points: [
        'A frame defines which rows the function sees: the whole partition (default with no ORDER BY), or a sliding window around the current row.',
        'ROWS counts physical rows; RANGE counts value ranges, which matters for dates with gaps.',
        'Running total: UNBOUNDED PRECEDING to CURRENT ROW. Moving average: n PRECEDING to CURRENT ROW.',
      ],
      snippet: 'SUM(x) OVER (ORDER BY day ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)\nAVG(x) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW)',
    },
  },
];
