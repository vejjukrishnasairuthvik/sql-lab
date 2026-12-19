import type { Challenge } from '../challenge-types';

export const MODULE_2: Challenge[] = [
  {
    id: 'm2c1',
    moduleId: 2,
    title: 'COUNT(*) is not COUNT(column)',
    dataset: 'ecommerce',
    level: 'warmup',
    prompt:
      'For each order status, report how many orders exist and how many of them actually have a ship date. Return status, orders and with_ship_date, ordered by status.',
    expectedColumns: ['status', 'orders', 'with_ship_date'],
    ordering: 'ORDER BY status ascending',
    orderMatters: true,
    starter: 'SELECT status, COUNT(*) AS orders\nFROM orders\nGROUP BY status\n',
    reference:
      'SELECT status, COUNT(*) AS orders, COUNT(shipped_at) AS with_ship_date\nFROM orders\nGROUP BY status\nORDER BY status ASC;',
    hints: [
      'One aggregate counts rows, the other counts values. COUNT(*) counts every row in the group; COUNT(column) counts only the rows where that column is not NULL.',
      'SELECT status, COUNT(___) AS orders, COUNT(___) AS with_ship_date\nFROM orders\nGROUP BY status\nORDER BY status ASC;',
      'SELECT status, COUNT(*) AS orders, COUNT(shipped_at) AS with_ship_date\nFROM orders\nGROUP BY status\nORDER BY status ASC;\n\nPending and cancelled orders have a NULL ship date, so the two numbers differ for those groups. That difference is the whole point.',
    ],
    walkthrough: [
      'GROUP BY status collapses the 140 orders into one row per status.',
      'COUNT(*) counts rows in the group, NULLs included.',
      'COUNT(shipped_at) counts only non-NULL ship dates, so unshipped orders drop out of that count.',
      'Aliases (AS orders) name the output columns; the grader compares names.',
    ],
    concept: {
      title: 'Aggregates collapse rows',
      points: [
        'COUNT(*) counts rows. COUNT(col) counts non-NULL values of col. COUNT(DISTINCT col) counts unique non-NULL values.',
        'SUM, AVG, MIN, MAX all ignore NULLs. AVG(col) divides by the non-NULL count, not the row count.',
        'Every non-aggregated column in SELECT must appear in GROUP BY, or the result is arbitrary.',
      ],
      snippet: 'SELECT status, COUNT(*) AS rows_, COUNT(shipped_at) AS known\nFROM orders\nGROUP BY status;',
    },
  },
  {
    id: 'm2c2',
    moduleId: 2,
    title: 'WHERE filters rows, HAVING filters groups',
    dataset: 'ecommerce',
    level: 'core',
    prompt:
      'Which order statuses carry real volume? Return status and order count for statuses with at least 20 orders, biggest first, then by status.',
    expectedColumns: ['status', 'orders'],
    ordering: 'ORDER BY orders DESC, status ASC',
    orderMatters: true,
    starter: 'SELECT status, COUNT(*) AS orders\nFROM orders\nGROUP BY status\n',
    reference:
      'SELECT status, COUNT(*) AS orders\nFROM orders\nGROUP BY status\nHAVING COUNT(*) >= 20\nORDER BY orders DESC, status ASC;',
    hints: [
      'The condition is on a group total, not on a single row, so it cannot go in WHERE. HAVING runs after GROUP BY and can use aggregates.',
      'GROUP BY status\nHAVING COUNT(*) >= ___\nORDER BY orders DESC, status ASC;',
      'SELECT status, COUNT(*) AS orders\nFROM orders\nGROUP BY status\nHAVING COUNT(*) >= 20\nORDER BY orders DESC, status ASC;\n\nPutting COUNT(*) >= 20 in WHERE fails with "misuse of aggregate", because WHERE runs before grouping exists.',
    ],
    walkthrough: [
      'GROUP BY status builds one group per status.',
      'COUNT(*) AS orders computes the group size and names it.',
      'HAVING COUNT(*) >= 20 throws away small groups after they are built.',
      'ORDER BY orders DESC sorts by the alias, which is legal in ORDER BY (but not in WHERE).',
      'SQLite tolerates HAVING orders >= 20 on the alias too; PostgreSQL does not. Prefer repeating the aggregate.',
    ],
    concept: {
      title: 'The logical order of a query',
      points: [
        'FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT. Each step can only see what came before it.',
        'WHERE cannot see aggregates. HAVING can see both aggregates and grouped columns.',
        'Filtering rows in WHERE before grouping is cheaper than filtering groups in HAVING after.',
      ],
      snippet: 'SELECT status, COUNT(*) AS orders\nFROM orders\nWHERE total > 0        -- rows\nGROUP BY status\nHAVING COUNT(*) >= 20  -- groups\nORDER BY orders DESC;',
    },
  },
  {
    id: 'm2c3',
    moduleId: 2,
    title: 'Conditional pivot with CASE',
    dataset: 'ecommerce',
    level: 'core',
    prompt:
      'One row per sales channel showing how many orders were cancelled and how many were refunded, plus the channel total. Return channel, cancelled, refunded and total_orders, ordered by channel.',
    expectedColumns: ['channel', 'cancelled', 'refunded', 'total_orders'],
    ordering: 'ORDER BY channel ascending',
    orderMatters: true,
    starter: 'SELECT channel, COUNT(*) AS total_orders\nFROM orders\nGROUP BY channel\n',
    reference:
      "SELECT channel,\n       SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,\n       SUM(CASE WHEN status = 'refunded' THEN 1 ELSE 0 END) AS refunded,\n       COUNT(*) AS total_orders\nFROM orders\nGROUP BY channel\nORDER BY channel ASC;",
    hints: [
      'You need two different counts from the same groups. CASE turns each row into a 1 or a 0 depending on its status, and SUM adds those up: that is a conditional count.',
      "SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled\nSUM(CASE WHEN status = 'refunded' THEN 1 ELSE 0 END) AS refunded",
      "SELECT channel,\n       SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,\n       SUM(CASE WHEN status = 'refunded' THEN 1 ELSE 0 END) AS refunded,\n       COUNT(*) AS total_orders\nFROM orders\nGROUP BY channel\nORDER BY channel ASC;\n\nCOUNT(CASE WHEN status = 'cancelled' THEN 1 END) also works: the missing ELSE gives NULL, and COUNT skips NULLs.",
    ],
    walkthrough: [
      'CASE WHEN status = ... THEN 1 ELSE 0 END produces a 1 for matching rows and a 0 for the rest.',
      'SUM over that column counts the matches without needing a separate query per status.',
      'Doing it twice gives two pivoted columns in one pass over the table.',
      'COUNT(*) gives the denominator for each channel.',
      'This is the standard way to pivot without a PIVOT keyword; SQLite has no PIVOT at all.',
    ],
    concept: {
      title: 'CASE inside an aggregate',
      points: [
        'CASE WHEN cond THEN value ELSE value END is an inline if. It works anywhere an expression works.',
        'Wrapping it in SUM or COUNT turns one pass over the table into several pivoted metrics.',
        'Always give the ELSE branch a 0 when you SUM, otherwise the NULLs are ignored and the total silently shrinks.',
      ],
      snippet: "SUM(CASE WHEN status = 'paid' THEN total ELSE 0 END) AS paid_revenue",
    },
  },
  {
    id: 'm2c4',
    moduleId: 2,
    title: 'Percentages without dividing by zero',
    dataset: 'ecommerce',
    level: 'stretch',
    prompt:
      'What share of all orders sits in each status? Return status, orders and pct_of_orders rounded to one decimal place, biggest share first, then by status.',
    expectedColumns: ['status', 'orders', 'pct_of_orders'],
    ordering: 'ORDER BY orders DESC, status ASC',
    orderMatters: true,
    starter: 'SELECT status, COUNT(*) AS orders\nFROM orders\nGROUP BY status\n',
    reference:
      'SELECT status,\n       COUNT(*) AS orders,\n       ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM orders), 1) AS pct_of_orders\nFROM orders\nGROUP BY status\nORDER BY orders DESC, status ASC;',
    hints: [
      'A percentage needs a denominator: the total number of orders, which is not in the grouped result. A scalar subquery in the SELECT list gives you that single number. NULLIF protects the division.',
      'ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM orders), 1) AS pct_of_orders',
      'SELECT status,\n       COUNT(*) AS orders,\n       ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM orders), 1) AS pct_of_orders\nFROM orders\nGROUP BY status\nORDER BY orders DESC, status ASC;\n\n100.0 rather than 100 forces floating-point division. With integer division 3/7 is 0, which is a classic silent zero.',
    ],
    walkthrough: [
      '(SELECT COUNT(*) FROM orders) is a scalar subquery: it returns exactly one row and one column, so it can be used anywhere a number is allowed.',
      '100.0 * COUNT(*) converts to floating point before dividing, so the result is not truncated to an integer.',
      'ROUND(..., 1) keeps one decimal place, which is what the grader compares.',
      'The subquery is not correlated, so SQLite computes it once for the whole query.',
    ],
    concept: {
      title: 'Safe division and percentages',
      points: [
        'Integer division truncates in SQLite: 3 / 7 is 0. Multiply by 1.0 or 100.0 first.',
        'Divide by NULLIF(denominator, 0) so a zero denominator becomes NULL instead of an error.',
        'ROUND(x, n) is presentation. Do the rounding in SQL when the output is graded, or both sides will differ in the last decimal.',
      ],
      snippet: 'ROUND(100.0 * part / NULLIF(total, 0), 1) AS pct',
    },
  },
  {
    id: 'm2c5',
    moduleId: 2,
    title: 'Monthly revenue, only the good months',
    dataset: 'ecommerce',
    level: 'stretch',
    prompt:
      "Revenue by month for orders that actually count (status paid or shipped). Return month as 'YYYY-MM', orders and revenue rounded to 2 decimals, keeping only months with more than 6000 in revenue, ordered by month.",
    expectedColumns: ['month', 'orders', 'revenue'],
    ordering: 'ORDER BY month ascending',
    orderMatters: true,
    starter: "SELECT strftime('%Y-%m', created_at) AS month, COUNT(*) AS orders\nFROM orders\n",
    reference:
      "SELECT strftime('%Y-%m', created_at) AS month,\n       COUNT(*) AS orders,\n       ROUND(SUM(total), 2) AS revenue\nFROM orders\nWHERE status IN ('paid', 'shipped')\nGROUP BY month\nHAVING SUM(total) > 6000\nORDER BY month ASC;",
    hints: [
      'Three steps: filter to the statuses that count, cut the timestamp down to a month, then group by that month and drop the months that are too small.',
      "WHERE status IN ('paid', 'shipped')\nGROUP BY month\nHAVING SUM(total) > ___",
      "SELECT strftime('%Y-%m', created_at) AS month,\n       COUNT(*) AS orders,\n       ROUND(SUM(total), 2) AS revenue\nFROM orders\nWHERE status IN ('paid', 'shipped')\nGROUP BY month\nHAVING SUM(total) > 6000\nORDER BY month ASC;\n\nSQLite groups by the alias month, which it allows. PostgreSQL does not, so there you repeat strftime(...) in GROUP BY.",
    ],
    walkthrough: [
      "WHERE status IN ('paid', 'shipped') removes cancelled, pending and refunded orders before any maths happens.",
      "strftime('%Y-%m', created_at) turns a full timestamp into a month key such as 2025-03.",
      'GROUP BY month groups on that expression, and SQLite lets you use the SELECT alias here.',
      'SUM(total) adds up the revenue inside each group; ROUND(..., 2) fixes floating-point noise.',
      'HAVING SUM(total) > 6000 drops the months that did not earn enough.',
    ],
    concept: {
      title: 'Date maths in SQLite',
      points: [
        "strftime('%Y-%m', col) is the standard month bucket. date(col) gives YYYY-MM-DD.",
        "SQLite has no date type: dates are TEXT in ISO format, which sorts and compares correctly as text.",
        "PostgreSQL would use date_trunc('month', col); T-SQL would use DATEFROMPARTS or FORMAT. Same idea, different function.",
      ],
      snippet: "SELECT strftime('%Y-%m', created_at) AS month, SUM(total)\nFROM orders\nGROUP BY month;",
    },
  },
];
