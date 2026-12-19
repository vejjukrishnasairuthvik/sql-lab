import type { Challenge } from '../challenge-types';

export const MODULE_4: Challenge[] = [
  {
    id: 'm4c1',
    moduleId: 4,
    title: 'Scalar subquery: above-average plans',
    dataset: 'saas',
    level: 'warmup',
    prompt:
      'Return the id, name and monthly_price of every plan priced above the average plan price, most expensive first. Compute the average inside the query, do not type it in.',
    expectedColumns: ['id', 'name', 'monthly_price'],
    ordering: 'ORDER BY monthly_price DESC',
    orderMatters: true,
    starter: 'SELECT id, name, monthly_price\nFROM plans\nWHERE monthly_price > \n',
    reference:
      'SELECT id, name, monthly_price\nFROM plans\nWHERE monthly_price > (SELECT AVG(monthly_price) FROM plans)\nORDER BY monthly_price DESC;',
    hints: [
      'You cannot write WHERE monthly_price > AVG(monthly_price): aggregates are not allowed in WHERE. A subquery that returns one value can stand where a number stands.',
      'WHERE monthly_price > (SELECT AVG(___) FROM plans)',
      'SELECT id, name, monthly_price\nFROM plans\nWHERE monthly_price > (SELECT AVG(monthly_price) FROM plans)\nORDER BY monthly_price DESC;\n\nA subquery that returns exactly one row and one column is a scalar. It can go in SELECT, WHERE or HAVING. If it returns more than one row, SQLite raises an error.',
    ],
    walkthrough: [
      '(SELECT AVG(monthly_price) FROM plans) runs once and returns a single number.',
      'The outer WHERE compares each plan price against that number.',
      'The outer query never sees the inner table alias, so there is no ambiguity.',
      'Typing the average in by hand would break the moment the plan list changes, and the hidden dataset proves it.',
    ],
    concept: {
      title: 'Three shapes of subquery',
      points: [
        'Scalar: returns one row, one column. Usable anywhere a value is allowed.',
        'Row / table: returns a list. Use with IN, ANY, or in FROM as a derived table.',
        'Correlated: references the outer query, so it is re-evaluated per row. Powerful, and easy to make slow.',
      ],
      snippet: 'WHERE price > (SELECT AVG(price) FROM products)',
    },
  },
  {
    id: 'm4c2',
    moduleId: 4,
    title: 'Nested IN subqueries',
    dataset: 'saas',
    level: 'core',
    prompt:
      'Return the id and company of every account that has ever held a subscription on a plan priced above 400. Use IN with a subquery. Order by id.',
    expectedColumns: ['id', 'company'],
    ordering: 'ORDER BY id ascending',
    orderMatters: true,
    starter: 'SELECT id, company\nFROM accounts\nWHERE id IN (\n  SELECT account_id FROM subscriptions\n)\n',
    reference:
      'SELECT id, company\nFROM accounts\nWHERE id IN (\n  SELECT account_id\n  FROM subscriptions\n  WHERE plan_id IN (SELECT id FROM plans WHERE monthly_price > 400)\n)\nORDER BY id ASC;',
    hints: [
      'Work outwards: which plan ids are expensive, which accounts held those plans, then which accounts those are. Two IN subqueries stack cleanly.',
      'WHERE id IN (\n  SELECT account_id FROM subscriptions\n  WHERE plan_id IN (SELECT id FROM plans WHERE monthly_price > ___)\n)',
      'SELECT id, company\nFROM accounts\nWHERE id IN (\n  SELECT account_id FROM subscriptions\n  WHERE plan_id IN (SELECT id FROM plans WHERE monthly_price > 400)\n)\nORDER BY id ASC;\n\nJOIN plus DISTINCT gives the same answer. IN is usually easier to read when the question is "does a matching row exist somewhere".',
    ],
    walkthrough: [
      'The innermost query returns the ids of plans above 400.',
      'The middle query turns those into account ids from subscriptions, and IN deduplicates them for you.',
      'The outer query keeps the accounts whose id appears in that list.',
      'IN handles duplicates automatically: an account with three premium subscriptions still appears once.',
      'A JOIN would need DISTINCT to match this. That is the trade-off between the two styles.',
    ],
    concept: {
      title: 'IN takes a list',
      points: [
        'x IN (subquery) is true when x equals any value the subquery returns. Duplicates in the list do not duplicate the outer rows.',
        'NOT IN is the dangerous one: if the list contains a single NULL, the whole predicate is UNKNOWN and nothing matches.',
        'EXISTS is usually faster than IN on large sets, because it can stop at the first match.',
      ],
      snippet: 'WHERE account_id IN (SELECT id FROM accounts WHERE country = \'IN\')',
    },
  },
  {
    id: 'm4c3',
    moduleId: 4,
    title: 'EXISTS and the NOT IN trap',
    dataset: 'saas',
    level: 'stretch',
    prompt:
      'Return the id and company of every account that has never been invoiced, ordered by id. Use NOT EXISTS, and understand why NOT IN would be the wrong tool here.',
    expectedColumns: ['id', 'company'],
    ordering: 'ORDER BY id ascending',
    orderMatters: true,
    starter: 'SELECT a.id, a.company\nFROM accounts a\nWHERE NOT EXISTS (\n  SELECT 1 FROM invoices i\n)\n',
    reference:
      'SELECT a.id, a.company\nFROM accounts a\nWHERE NOT EXISTS (\n  SELECT 1 FROM invoices i WHERE i.account_id = a.id\n)\nORDER BY a.id ASC;',
    hints: [
      'The subquery has to be correlated: it must reference the outer account, otherwise it answers "are there any invoices at all" instead of "are there invoices for this account".',
      'WHERE NOT EXISTS (\n  SELECT 1 FROM invoices i WHERE i.account_id = a.___\n)',
      'SELECT a.id, a.company\nFROM accounts a\nWHERE NOT EXISTS (SELECT 1 FROM invoices i WHERE i.account_id = a.id)\nORDER BY a.id ASC;\n\nNOT IN (SELECT account_id FROM invoices) would return nothing if any account_id were NULL, because NULL poisons the comparison. NOT EXISTS has no such trap, and it stops at the first matching row.',
    ],
    walkthrough: [
      'EXISTS returns true as soon as the subquery produces one row, so SELECT 1 is enough.',
      'The WHERE inside the subquery ties it to the current outer account, which makes it correlated.',
      'NOT EXISTS flips it: keep the accounts where no invoice exists for that account.',
      'It is an anti-join, exactly like LEFT JOIN ... WHERE i.id IS NULL, and SQLite often plans them identically.',
      'NOT IN with a NULL in the list would silently return zero rows. That is the trap this challenge is about.',
    ],
    concept: {
      title: 'EXISTS vs IN',
      points: [
        'EXISTS is a boolean test: does the subquery return at least one row? It never cares about the values.',
        'NOT IN (list with a NULL) returns no rows at all, because x <> NULL is UNKNOWN.',
        'For "has a matching row" questions, EXISTS is clearer and usually faster than IN with DISTINCT.',
      ],
      snippet: 'WHERE EXISTS (SELECT 1 FROM invoices i WHERE i.account_id = a.id)',
    },
  },
  {
    id: 'm4c4',
    moduleId: 4,
    title: 'A CTE for monthly active accounts',
    dataset: 'saas',
    level: 'core',
    prompt:
      'Return monthly active accounts for 2025: the month as YYYY-MM and active_accounts, the number of distinct accounts that produced at least one product event that month. Order by month.',
    expectedColumns: ['month', 'active_accounts'],
    ordering: 'ORDER BY month ascending',
    orderMatters: true,
    starter: "WITH monthly AS (\n  SELECT strftime('%Y-%m', occurred_at) AS month, account_id\n  FROM product_events\n)\nSELECT month, COUNT(*) AS active_accounts\nFROM monthly\nGROUP BY month\n",
    reference:
      "WITH monthly AS (\n  SELECT strftime('%Y-%m', occurred_at) AS month, account_id\n  FROM product_events\n  GROUP BY month, account_id\n)\nSELECT month, COUNT(*) AS active_accounts\nFROM monthly\nGROUP BY month\nORDER BY month ASC;",
    hints: [
      'Two steps: first get one row per account per month, then count those rows per month. The CTE holds the first step so the second stays readable.',
      "WITH monthly AS (\n  SELECT strftime('%Y-%m', occurred_at) AS month, account_id\n  FROM product_events\n  GROUP BY month, ___\n)",
      "WITH monthly AS (\n  SELECT strftime('%Y-%m', occurred_at) AS month, account_id\n  FROM product_events\n  GROUP BY month, account_id\n)\nSELECT month, COUNT(*) AS active_accounts\nFROM monthly\nGROUP BY month\nORDER BY month ASC;\n\nThe inner GROUP BY is what makes an account count once per month no matter how many events it fired. COUNT(DISTINCT account_id) in a single query also works, but the CTE keeps each step obvious.",
    ],
    walkthrough: [
      'The CTE monthly collapses the event log to one row per (month, account).',
      'GROUP BY month, account_id is what enforces "once per account per month".',
      'The outer query counts those rows per month, which is the active account count.',
      'CTEs are not temp tables: SQLite may inline them. They exist for readability and reuse.',
      'Adding a second CTE that joins monthly to accounts is how real analytics queries grow.',
    ],
    concept: {
      title: 'CTEs make a query readable',
      points: [
        'WITH name AS (SELECT ...) defines a named result you can reference later in the same statement.',
        'A CTE is scoped to one statement and can be referenced multiple times; it is not written to disk.',
        'Chain them: each CTE does one thing, and the final SELECT reads like a sentence.',
      ],
      snippet: 'WITH monthly AS (\n  SELECT strftime(\'%Y-%m\', ts) AS month, id\n  FROM events\n  GROUP BY 1, 2\n)\nSELECT month, COUNT(*) FROM monthly GROUP BY month;',
    },
  },
  {
    id: 'm4c5',
    moduleId: 4,
    title: 'Recursive CTE: a date spine',
    dataset: 'saas',
    level: 'stretch',
    prompt:
      'Return every day from 2025-04-01 to 2025-04-14 with the number of product events on that day, including days with zero events. Columns: day and events, ordered by day.',
    expectedColumns: ['day', 'events'],
    ordering: 'ORDER BY day ascending',
    orderMatters: true,
    starter: "WITH RECURSIVE days(d) AS (\n  SELECT '2025-04-01'\n  UNION ALL\n  SELECT date(d, '+1 day') FROM days\n)\nSELECT d, 0 FROM days\n",
    reference:
      "WITH RECURSIVE days(d) AS (\n  SELECT '2025-04-01'\n  UNION ALL\n  SELECT date(d, '+1 day') FROM days WHERE d < '2025-04-14'\n)\nSELECT days.d AS day, COUNT(e.id) AS events\nFROM days\nLEFT JOIN product_events e ON date(e.occurred_at) = days.d\nGROUP BY days.d\nORDER BY days.d ASC;",
    hints: [
      'Two halves: generate the calendar, then left join the events onto it. The recursive part needs a WHERE that stops it, or it runs forever.',
      "WITH RECURSIVE days(d) AS (\n  SELECT '2025-04-01'\n  UNION ALL\n  SELECT date(d, '+1 day') FROM days WHERE d < '___'\n)\nSELECT days.d, COUNT(e.id)\nFROM days LEFT JOIN product_events e ON date(e.occurred_at) = days.d\nGROUP BY days.d",
      "WITH RECURSIVE days(d) AS (\n  SELECT '2025-04-01'\n  UNION ALL\n  SELECT date(d, '+1 day') FROM days WHERE d < '2025-04-14'\n)\nSELECT days.d AS day, COUNT(e.id) AS events\nFROM days\nLEFT JOIN product_events e ON date(e.occurred_at) = days.d\nGROUP BY days.d\nORDER BY days.d ASC;\n\nCOUNT(e.id) gives 0 on quiet days. COUNT(*) would give 1, because the LEFT JOIN still emits a row.",
    ],
    walkthrough: [
      'The anchor SELECT seeds the recursion with the first date.',
      'The recursive SELECT adds one day each round, using date(d, \'+1 day\').',
      "WHERE d < '2025-04-14' is the stop condition: without it the recursion never ends.",
      'The LEFT JOIN attaches events to each generated day, so empty days survive.',
      'COUNT(e.id) returns 0 for a day with no events; COUNT(*) would return 1.',
      'This is the standard date spine pattern: it is how you show zeros instead of hiding missing days.',
    ],
    concept: {
      title: 'Recursive CTEs build sequences',
      points: [
        'WITH RECURSIVE has an anchor query, UNION ALL, then a query that references the CTE itself.',
        'Always include a terminating condition. SQLite has a recursion limit, but a runaway query still burns the tab.',
        'Date spines are the most common use: every day, every month, so gaps show as zeros instead of disappearing.',
      ],
      snippet: "WITH RECURSIVE days(d) AS (\n  SELECT '2025-01-01'\n  UNION ALL\n  SELECT date(d, '+1 day') FROM days WHERE d < '2025-01-31'\n)",
    },
  },
];
