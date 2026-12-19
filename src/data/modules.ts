import type { Module } from './challenge-types';

export const MODULES: Module[] = [
  {
    id: 1,
    slug: 'core-querying',
    title: 'Core Querying & NULL Traps',
    goal: 'Read one table with confidence: pick columns, filter rows, deduplicate, sort, page, and handle missing values.',
    dataset: 'ecommerce',
    lesson: [
      {
        heading: 'The shape of a query',
        body: 'Every SELECT has the same skeleton. SQLite evaluates it in a fixed order that is not the order you write it: FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT. Knowing that order explains most error messages you will ever see.',
        code: 'SELECT   columns\nFROM     table\nWHERE    row conditions\nORDER BY columns\nLIMIT    n OFFSET m;',
      },
      {
        heading: 'Filtering rows',
        body: 'WHERE keeps rows where the condition is TRUE. Comparison operators are = <> > >= < <=. Text lives in single quotes, numbers do not. AND binds tighter than OR, so bracket every OR that sits next to an AND.',
        code: "WHERE category = 'Audio' AND (stock = 0 OR is_discontinued = 1)",
      },
      {
        heading: 'NULL is not a value',
        body: 'NULL means "unknown". NULL = NULL is not TRUE, it is UNKNOWN, so a row with a NULL never matches an equality test. Use IS NULL / IS NOT NULL to test for it, and COALESCE(col, fallback) to display something readable. Aggregates such as COUNT(col) and AVG(col) skip NULLs silently, which is why COUNT(*) and COUNT(col) differ.',
        code: "WHERE referral_source IS NULL\nSELECT COALESCE(referral_source, 'direct') AS referral_source",
      },
      {
        heading: 'Sorting and paging',
        body: 'ORDER BY sorts, ASC by default. LIMIT n returns n rows, OFFSET m skips m first. Without ORDER BY there is no guaranteed order, so LIMIT returns arbitrary rows. Add a unique tie-breaker so paging is stable.',
        code: 'ORDER BY total DESC, id ASC\nLIMIT 5 OFFSET 5',
      },
      {
        heading: 'DISTINCT',
        body: 'DISTINCT removes duplicate rows from the result. It applies to the whole SELECT list, so two columns means distinct pairs. COUNT(DISTINCT col) counts unique non-NULL values.',
        code: 'SELECT DISTINCT category FROM products ORDER BY category;',
      },
    ],
    pitfalls: [
      'Writing OR next to AND without brackets, which silently returns the wrong rows.',
      'Testing for NULL with = NULL, which returns nothing at all.',
      'Using LIMIT without ORDER BY and assuming the rows are "the first ones".',
      'Assuming DISTINCT applies to one column when it applies to the whole row.',
    ],
    dialect:
      "SQLite has no boolean type: comparisons return 1 or 0. LIMIT/OFFSET works the same in PostgreSQL, but T-SQL uses TOP or OFFSET ... FETCH NEXT, and Oracle uses FETCH FIRST. NULLs sort first in SQLite ASC and last in PostgreSQL ASC, so add NULLS LAST when the order matters.",
  },
  {
    id: 2,
    slug: 'aggregation',
    title: 'Aggregations & Conditional Logic',
    goal: 'Collapse many rows into answers: group, filter groups, pivot with CASE, and divide safely.',
    dataset: 'ecommerce',
    lesson: [
      {
        heading: 'Aggregates collapse a group to one row',
        body: 'COUNT, SUM, AVG, MIN and MAX take many rows and return one value per group. Without GROUP BY the whole table is one group. Every column in SELECT must be either aggregated or listed in GROUP BY.',
        code: 'SELECT status, COUNT(*) AS orders\nFROM orders\nGROUP BY status;',
      },
      {
        heading: 'COUNT(*) vs COUNT(col)',
        body: 'COUNT(*) counts rows. COUNT(col) counts rows where col is not NULL. COUNT(DISTINCT col) counts unique non-NULL values. AVG(col) divides by the non-NULL count, not the row count, which is the usual reason an average looks "wrong".',
        code: 'COUNT(*) AS orders, COUNT(shipped_at) AS with_ship_date',
      },
      {
        heading: 'WHERE vs HAVING',
        body: 'WHERE filters rows before grouping. HAVING filters groups after grouping and is the only place an aggregate condition can live. Putting COUNT(*) in WHERE raises "misuse of aggregate".',
        code: 'WHERE status IN (\'paid\',\'shipped\')\nGROUP BY month\nHAVING SUM(total) > 6000',
      },
      {
        heading: 'Pivot with CASE',
        body: 'SQLite has no PIVOT keyword. SUM(CASE WHEN condition THEN 1 ELSE 0 END) turns rows into columns in a single pass. Give the ELSE a zero, or the SUM skips NULLs and undercounts.',
        code: "SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled",
      },
      {
        heading: 'Percentages and safe division',
        body: 'Integer division truncates: 3/7 is 0. Multiply by 100.0 first. Guard the denominator with NULLIF(x, 0) so a zero becomes NULL instead of an error or a silent infinity.',
        code: 'ROUND(100.0 * part / NULLIF(total, 0), 1) AS pct',
      },
    ],
    pitfalls: [
      'Selecting a column that is neither aggregated nor in GROUP BY.',
      'Filtering an aggregate in WHERE instead of HAVING.',
      'Forgetting 100.0 and getting a percentage of 0.',
      'CASE without ELSE inside SUM, which quietly drops the non-matching rows.',
    ],
    dialect:
      "SQLite is unusually lenient: it lets you select ungrouped columns and use SELECT aliases in GROUP BY and HAVING. PostgreSQL and T-SQL reject both, so write the strict form. Integer division truncates in SQLite and PostgreSQL but not in T-SQL, where 3/7 is 0 too unless both sides are decimal.",
  },
  {
    id: 3,
    slug: 'joins',
    title: 'Joins & Set Operations',
    goal: 'Combine tables without losing rows or double counting, and stack result sets safely.',
    dataset: 'ecommerce',
    lesson: [
      {
        heading: 'Join on the key, always',
        body: 'A join pairs rows from two tables on a condition, usually foreign key = primary key. INNER JOIN keeps only matches. The join multiplies rows: a one-to-many join repeats the one side once per match, which is the source of most wrong totals in analytics.',
        code: 'FROM order_items oi\nJOIN products p ON p.id = oi.product_id\nJOIN orders   o ON o.id = oi.order_id',
      },
      {
        heading: 'LEFT JOIN keeps the left side',
        body: 'LEFT JOIN returns every row from the left table, filling NULLs where nothing matches. That is how you count zeros: COUNT(o.id) returns 0 for a customer with no orders, while COUNT(*) would return 1 because the phantom row still exists.',
        code: 'FROM users u LEFT JOIN orders o ON o.user_id = u.id',
      },
      {
        heading: 'Anti-joins',
        body: 'To find rows with no counterpart, LEFT JOIN and keep the NULLs, or use NOT EXISTS. Both are anti-joins; NOT EXISTS is usually the safer and faster of the two on large tables.',
        code: 'WHERE o.id IS NULL\n-- or\nWHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id)',
      },
      {
        heading: 'Fan-out debugging',
        body: 'If a total looks inflated, check the grain. Summing orders.total after joining order_items counts the same order once per line. Fix it by aggregating at the grain you need, or by pre-aggregating the many side in a CTE.',
        code: '-- wrong: order total repeated per line\nSUM(o.total)\n-- right: sum the line amounts\nSUM(oi.quantity * oi.unit_price)',
      },
      {
        heading: 'UNION vs UNION ALL',
        body: 'Both stack result sets with matching column counts and compatible types. UNION ALL keeps every row; UNION removes duplicates and costs a sort. Default to UNION ALL.',
        code: 'SELECT ... FROM users\nUNION ALL\nSELECT ... FROM orders',
      },
    ],
    pitfalls: [
      'Joining without an ON condition, which produces a cross join.',
      'Counting with COUNT(*) after a LEFT JOIN and reporting 1 instead of 0.',
      'Filtering a right-side column in WHERE, which silently turns a LEFT JOIN into an INNER JOIN.',
      'Summing a parent-level column after a one-to-many join and double counting.',
    ],
    dialect:
      "SQLite supports INNER, LEFT and CROSS joins, and since 3.39 also RIGHT and FULL OUTER. Older SQLite builds reject FULL OUTER JOIN, and MySQL has no FULL OUTER JOIN at all: you emulate it with LEFT UNION ALL RIGHT. USING (col) and NATURAL JOIN exist but hide the join condition, so prefer ON.",
  },
  {
    id: 4,
    slug: 'subqueries-ctes',
    title: 'Subqueries & CTEs',
    goal: 'Break a hard question into named steps, and know when EXISTS beats IN.',
    dataset: 'saas',
    lesson: [
      {
        heading: 'Scalar subqueries',
        body: 'A subquery returning one row and one column can stand wherever a value stands: in SELECT, WHERE or HAVING. This is how you compare a row against an aggregate of the same table.',
        code: 'WHERE monthly_price > (SELECT AVG(monthly_price) FROM plans)',
      },
      {
        heading: 'IN, EXISTS, and the NULL trap',
        body: 'IN takes a list and deduplicates it. EXISTS is a boolean test that stops at the first match. NOT IN with a NULL anywhere in the list returns no rows at all, because every comparison becomes UNKNOWN. NOT EXISTS has no such trap.',
        code: 'WHERE NOT EXISTS (SELECT 1 FROM invoices i WHERE i.account_id = a.id)',
      },
      {
        heading: 'CTEs: name your steps',
        body: 'WITH name AS (...) defines a named result for the rest of the statement. Chain several and each one does one job. A CTE is not a temp table: it is scoped to the statement and usually inlined by the optimiser.',
        code: 'WITH monthly AS (\n  SELECT strftime(\'%Y-%m\', ts) AS month, id FROM events GROUP BY 1, 2\n)\nSELECT month, COUNT(*) FROM monthly GROUP BY month;',
      },
      {
        heading: 'Recursive CTEs',
        body: 'WITH RECURSIVE has an anchor query, UNION ALL, and a query that references the CTE itself. Always include a terminating condition. The classic use is a date spine, which turns missing days into rows with zeros.',
        code: "WITH RECURSIVE days(d) AS (\n  SELECT '2025-04-01'\n  UNION ALL\n  SELECT date(d, '+1 day') FROM days WHERE d < '2025-04-14'\n)",
      },
    ],
    pitfalls: [
      'A subquery that returns several rows used with = or >, which errors.',
      'NOT IN against a nullable column, which returns zero rows.',
      'A recursive CTE with no WHERE to stop it.',
      'Uncorrelated subquery when you meant correlated: it answers a different question.',
    ],
    dialect:
      "SQLite supports CTEs and WITH RECURSIVE, but not MATERIALIZED hints before 3.35, and no FULL OUTER JOIN on older builds. PostgreSQL supports MATERIALIZED / NOT MATERIALIZED on CTEs; SQLite 3.35+ honours NOT MATERIALIZED. Recursive syntax differs in T-SQL (no RECURSIVE keyword) and Oracle (CONNECT BY).",
  },
  {
    id: 5,
    slug: 'window-functions',
    title: 'Window Functions',
    goal: 'Rank, compare to the previous row, and accumulate totals without collapsing the rows.',
    dataset: 'saas',
    lesson: [
      {
        heading: 'A window keeps every row',
        body: 'An aggregate collapses a group into one row. A window function computes across a set of related rows and writes the answer on every row. OVER () defines the window: PARTITION BY the group, ORDER BY the sequence.',
        code: 'ROW_NUMBER() OVER (PARTITION BY account_id ORDER BY started_at DESC) AS rn',
      },
      {
        heading: 'Top-N per group',
        body: 'Number the rows inside each group, then filter to number 1 (or <= 3). You cannot filter a window alias in the same SELECT, because windows are computed after WHERE. Wrap it in a CTE.',
        code: 'WITH ranked AS (\n  SELECT *, ROW_NUMBER() OVER (PARTITION BY account_id ORDER BY started_at DESC) AS rn\n  FROM subscriptions\n)\nSELECT * FROM ranked WHERE rn = 1;',
      },
      {
        heading: 'ROW_NUMBER vs RANK vs DENSE_RANK',
        body: 'ROW_NUMBER never ties: 1,2,3,4. RANK ties and then skips: 1,1,3,4. DENSE_RANK ties without skipping: 1,1,2,3. Pick by whether ties should share a position and whether gaps matter.',
        code: 'RANK() OVER (ORDER BY mrr DESC), DENSE_RANK() OVER (ORDER BY mrr DESC)',
      },
      {
        heading: 'Frames: running totals and moving averages',
        body: 'The frame decides which rows the function sees. UNBOUNDED PRECEDING to CURRENT ROW is a running total. 6 PRECEDING to CURRENT ROW is a seven-row moving average. ROWS counts rows, RANGE counts values.',
        code: 'SUM(x) OVER (ORDER BY day ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)',
      },
      {
        heading: 'LAG and LEAD',
        body: 'LAG(col, n) reads n rows back in the window order, LEAD reads forward. The first rows come back NULL, which is a fact about the data, not an error. For true calendar gaps you need a date spine first.',
        code: 'LAG(billed) OVER (ORDER BY month) AS prev_month',
      },
    ],
    pitfalls: [
      'Filtering a window function in WHERE instead of a wrapping CTE.',
      'Using RANK when you need exactly one row per group.',
      'Assuming 7 PRECEDING rows means 7 calendar days.',
      'Forgetting that a window without ORDER BY has no defined frame.',
    ],
    dialect:
      "SQLite has supported window functions since 3.25 and they behave like PostgreSQL. MySQL 8+ and T-SQL match closely. T-SQL also offers TOP OVER and OFFSET/FETCH. Named windows (WINDOW w AS (...)) work in PostgreSQL and SQLite, not in T-SQL.",
  },
  {
    id: 6,
    slug: 'production-analytics',
    title: 'Real-World Production & Analytics',
    goal: 'Survive messy data: dedupe event logs, measure funnels and cohorts, and define churn precisely.',
    dataset: 'crm',
    lesson: [
      {
        heading: 'Real logs are dirty',
        body: 'Marketing and product event tables arrive with duplicate rows, NULLs in the middle of a key, and timestamps that are strings. Before any metric, define the business key of one real event and deduplicate on it.',
        code: 'SELECT DISTINCT campaign_id, subscriber_id, sent_at FROM sends',
      },
      {
        heading: 'Funnels measure distinct entities',
        body: 'Every funnel step counts people, not events. Collapse the many side first, then COUNT(DISTINCT entity). The denominator is the previous step, guarded with NULLIF.',
        code: 'COUNT(DISTINCT CASE WHEN clicked THEN subscriber_id END) / NULLIF(COUNT(DISTINCT subscriber_id), 0)',
      },
      {
        heading: 'Cohorts and retention',
        body: 'Group users by the period they started, then measure activity inside each cohort. The denominator is the cohort size. Date arithmetic is where dialects diverge most: julianday() in SQLite, INTERVAL in PostgreSQL, DATEDIFF in T-SQL.',
        code: "strftime('%Y-%m', signup_date) AS cohort_month",
      },
      {
        heading: 'Churn is a negative definition',
        body: '"Has not done X since Y" is NOT EXISTS, not a column comparison. Decide explicitly whether users with zero activity belong in the segment, and be deliberate about the boundary day.',
        code: 'AND NOT EXISTS (SELECT 1 FROM events e WHERE e.user_id = u.id AND e.ts >= cutoff)',
      },
      {
        heading: 'Segments are testable definitions',
        body: 'A segment is a WHERE clause over per-entity aggregates. Build the metrics in a CTE, filter them at the end, and keep the definition in version control. Spreadsheet segments cannot be audited; SQL can.',
        code: 'WITH per_user AS (SELECT user_id, COUNT(*) AS sends FROM ...)\nSELECT * FROM per_user WHERE sends >= 3 AND clicks = 0;',
      },
    ],
    pitfalls: [
      'Counting rows instead of people in a funnel.',
      'Letting a duplicate export row inflate every metric downstream.',
      'A date filter in WHERE that silently removes the cohort members you meant to keep.',
      'Comparing timestamps as strings across timezones.',
    ],
    dialect:
      "SQLite dates are ISO strings and date maths goes through date(), datetime() and julianday(). PostgreSQL has real date types and INTERVAL arithmetic. T-SQL uses DATEADD/DATEDIFF. Warehouse SQL (BigQuery, Snowflake) has DATE_TRUNC with a different argument order. Always check the dialect note before porting a query.",
  },
];
