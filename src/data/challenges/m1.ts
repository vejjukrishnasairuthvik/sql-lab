import type { Challenge } from '../challenge-types';

export const MODULE_1: Challenge[] = [
  {
    id: 'm1c1',
    moduleId: 1,
    title: 'Filter the catalogue',
    dataset: 'ecommerce',
    level: 'warmup',
    prompt:
      'The merchandising team wants the premium audio range. Return the id, name and price of every product in the Audio category priced above 100, cheapest first.',
    expectedColumns: ['id', 'name', 'price'],
    ordering: 'ORDER BY price ascending',
    orderMatters: true,
    starter: 'SELECT\n  -- your columns here\nFROM products\n',
    reference:
      "SELECT id, name, price\nFROM products\nWHERE category = 'Audio' AND price > 100\nORDER BY price ASC;",
    hints: [
      'Two conditions narrow the rows: the category is Audio, and the price is above 100. Combine them with AND in a single WHERE clause, then sort the surviving rows by price.',
      "SELECT id, name, price\nFROM products\nWHERE category = '___' AND price > ___\nORDER BY price ___;",
      "SELECT id, name, price\nFROM products\nWHERE category = 'Audio' AND price > 100\nORDER BY price ASC;\n\nText values need single quotes, numbers do not. ORDER BY price defaults to ASC, so writing it out is optional but clearer.",
    ],
    walkthrough: [
      'SELECT id, name, price picks three columns; the result will have exactly those names, in that order.',
      "FROM products says which table to read.",
      "WHERE category = 'Audio' keeps only audio products. Text literals use single quotes in every SQL dialect.",
      'AND price > 100 keeps only rows that also cost more than 100. Both sides must be true for a row to survive.',
      'ORDER BY price ASC sorts ascending; the grader checks order because the prompt asked for it.',
    ],
    concept: {
      title: 'WHERE is a row filter',
      points: [
        'WHERE runs before SELECT, so it can only see columns from the tables in FROM, never aliases you defined in SELECT.',
        'Comparison operators: = <> > >= < <=. Text uses single quotes.',
        'A row survives only when the whole condition evaluates to TRUE. NULL makes it UNKNOWN, which is not TRUE, so the row is dropped.',
      ],
      snippet: "SELECT col1, col2\nFROM table_name\nWHERE condition_one AND condition_two\nORDER BY col1 ASC;",
    },
  },
  {
    id: 'm1c2',
    moduleId: 1,
    title: 'The AND / OR precedence trap',
    dataset: 'ecommerce',
    level: 'core',
    prompt:
      "Find app-channel orders that were cancelled or refunded. Return id, channel, status and total, ordered by id. Careful: without brackets, AND binds tighter than OR and you will pull in cancelled and refunded orders from every channel.",
    expectedColumns: ['id', 'channel', 'status', 'total'],
    ordering: 'ORDER BY id ascending',
    orderMatters: true,
    starter: 'SELECT id, channel, status, total\nFROM orders\nWHERE \n',
    reference:
      "SELECT id, channel, status, total\nFROM orders\nWHERE channel = 'app' AND (status = 'cancelled' OR status = 'refunded')\nORDER BY id ASC;",
    hints: [
      'AND is evaluated before OR. Written without brackets, the channel filter only applies to the left half of the OR and you get cancelled and refunded orders from every channel.',
      "WHERE channel = '___' AND (status = 'cancelled' OR status = '___')\nORDER BY id ASC",
      "SELECT id, channel, status, total\nFROM orders\nWHERE channel = 'app' AND (status = 'cancelled' OR status = 'refunded')\nORDER BY id ASC;\n\nThe brackets are the whole lesson: they force the OR to resolve first, then AND applies the channel filter to that result.",
    ],
    walkthrough: [
      'The OR sits inside brackets, so SQLite evaluates (status cancelled OR refunded) first.',
      "Then AND channel = 'app' filters that intermediate set.",
      "Written without brackets, SQLite reads it as (channel = 'app' AND status = 'cancelled') OR status = 'refunded', which returns refunded orders from every channel.",
      'Order of clauses still matters: WHERE before ORDER BY, always.',
    ],
    concept: {
      title: 'Bracket your ORs',
      points: [
        'Precedence order: NOT, then AND, then OR. Mixed AND/OR without brackets is the single most common silent-wrong-answer bug in SQL.',
        'Treat brackets as free. Write the logical grouping you mean, every time.',
        'The same rule applies to NOT: NOT a = 1 AND b = 2 is not the same as NOT (a = 1 AND b = 2).',
      ],
      snippet: "WHERE a = 1 AND (b = 2 OR c = 3)   -- what you meant\nWHERE a = 1 AND b = 2 OR c = 3     -- what SQLite reads",
    },
  },
  {
    id: 'm1c3',
    moduleId: 1,
    title: 'Distinct categories',
    dataset: 'ecommerce',
    level: 'warmup',
    prompt:
      'The catalogue page needs a category filter. Return each distinct product category once, in alphabetical order.',
    expectedColumns: ['category'],
    ordering: 'ORDER BY category ascending',
    orderMatters: true,
    starter: 'SELECT category\nFROM products\n',
    reference: 'SELECT DISTINCT category\nFROM products\nORDER BY category ASC;',
    hints: [
      'There are 18 products but only a handful of categories, so you need to collapse the repeats. DISTINCT does that on the selected columns.',
      'SELECT DISTINCT ___\nFROM products\nORDER BY ___ ASC;',
      'SELECT DISTINCT category\nFROM products\nORDER BY category ASC;\n\nDISTINCT applies to the whole selected row, not to one column. If you selected two columns, you would get distinct pairs.',
    ],
    walkthrough: [
      'SELECT DISTINCT category reads the category column for every product.',
      'DISTINCT removes duplicate rows from the result, so each category appears once.',
      'ORDER BY category ASC makes the output deterministic, which is why the grader checks order here.',
      'DISTINCT is not a filter: to remove rows by a condition, use WHERE. To count unique values, use COUNT(DISTINCT column).',
    ],
    concept: {
      title: 'DISTINCT deduplicates rows',
      points: [
        'DISTINCT works on the entire SELECT list. Two columns means distinct pairs, not distinct values of each.',
        'DISTINCT has a cost: it sorts or hashes the result. On a large table, GROUP BY is often cheaper and gives you aggregates too.',
        'COUNT(DISTINCT col) counts unique non-NULL values and is the right tool for "how many different".',
      ],
      snippet: 'SELECT DISTINCT category FROM products;\nSELECT COUNT(DISTINCT category) AS categories FROM products;',
    },
  },
  {
    id: 'm1c4',
    moduleId: 1,
    title: 'Page two of the biggest orders',
    dataset: 'ecommerce',
    level: 'core',
    prompt:
      'Support wants the second page of the largest orders: five rows per page, biggest total first. Return id, user_id, status and total for rows 6 to 10, breaking ties on total by id ascending so paging is stable.',
    expectedColumns: ['id', 'user_id', 'status', 'total'],
    ordering: 'ORDER BY total DESC, id ASC with LIMIT 5 OFFSET 5',
    orderMatters: true,
    starter: 'SELECT id, user_id, status, total\nFROM orders\nORDER BY total DESC\n',
    reference: 'SELECT id, user_id, status, total\nFROM orders\nORDER BY total DESC, id ASC\nLIMIT 5 OFFSET 5;',
    hints: [
      'Page two means skip the first five rows and take the next five. LIMIT sets how many rows come back, OFFSET says how many to skip first.',
      'ORDER BY total DESC, id ___\nLIMIT ___ OFFSET ___;',
      'SELECT id, user_id, status, total\nFROM orders\nORDER BY total DESC, id ASC\nLIMIT 5 OFFSET 5;\n\nThe id tie-break matters: two orders with the same total could otherwise swap places between pages and a customer would see one twice and miss another.',
    ],
    walkthrough: [
      'ORDER BY total DESC puts the biggest orders first.',
      ', id ASC breaks ties on total deterministically, which is what makes paging stable.',
      'LIMIT 5 returns five rows.',
      'OFFSET 5 skips the first five, so you get rows 6 to 10.',
      'Never page with OFFSET on a table that changes underneath you: rows shift. Keyset paging (WHERE total < last_seen_total) is the production-safe version.',
    ],
    concept: {
      title: 'LIMIT and OFFSET need a total order',
      points: [
        'LIMIT n returns at most n rows; OFFSET m skips m rows first. Order of clauses: ORDER BY, then LIMIT, then OFFSET.',
        'Without ORDER BY the row order is arbitrary. LIMIT without ORDER BY returns an arbitrary n rows, not "the first n".',
        'Always add a unique tie-breaker (usually the primary key) so ties do not shuffle between pages.',
      ],
      snippet: 'SELECT *\nFROM orders\nORDER BY total DESC, id ASC\nLIMIT 10 OFFSET 20;   -- rows 21-30',
    },
  },
  {
    id: 'm1c5',
    moduleId: 1,
    title: 'Missing data is not empty text',
    dataset: 'ecommerce',
    level: 'core',
    prompt:
      "Every customer whose referral_source is NULL, with the source shown as 'direct' instead of blank. Return id, name and the label column named referral_source, ordered by id.",
    expectedColumns: ['id', 'name', 'referral_source'],
    ordering: 'ORDER BY id ascending',
    orderMatters: true,
    starter: 'SELECT id, name, referral_source\nFROM users\nWHERE \n',
    reference:
      "SELECT id, name, COALESCE(referral_source, 'direct') AS referral_source\nFROM users\nWHERE referral_source IS NULL\nORDER BY id ASC;",
    hints: [
      "Two jobs: keep only rows where the value is missing, and replace that missing value with the text 'direct'. IS NULL finds the rows, COALESCE fills the hole.",
      "SELECT id, name, COALESCE(referral_source, '___') AS referral_source\nFROM users\nWHERE referral_source ___ NULL\nORDER BY id ASC;",
      "SELECT id, name, COALESCE(referral_source, 'direct') AS referral_source\nFROM users\nWHERE referral_source IS NULL\nORDER BY id ASC;\n\nreferral_source = NULL is never true, because NULL is not equal to anything, not even itself. IS NULL is the only correct test.",
    ],
    walkthrough: [
      'WHERE referral_source IS NULL keeps the rows where nobody recorded a source.',
      "COALESCE returns its first non-NULL argument, so a NULL becomes the string 'direct'.",
      'AS referral_source names the output column exactly as the prompt asks. Column names are part of the contract.',
      "Rows that already have a source would be returned unchanged by COALESCE, but WHERE has already removed them here.",
    ],
    concept: {
      title: 'NULL is unknown, not empty',
      points: [
        'NULL means "no value recorded". It is not 0 and not the empty string.',
        'Any comparison with NULL yields UNKNOWN: NULL = NULL is not true. Use IS NULL / IS NOT NULL.',
        'COALESCE(a, b, c) returns the first non-NULL argument. IFNULL(a, b) is the two-argument SQLite shorthand.',
        'NULLs sort first in SQLite ASC (last in PostgreSQL ASC), and they are ignored by most aggregates.',
      ],
      snippet: "SELECT COALESCE(referral_source, 'direct') AS referral_source\nFROM users\nWHERE referral_source IS NULL;",
    },
  },
];
