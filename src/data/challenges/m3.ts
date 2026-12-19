import type { Challenge } from '../challenge-types';

export const MODULE_3: Challenge[] = [
  {
    id: 'm3c1',
    moduleId: 3,
    title: 'Revenue by category',
    dataset: 'ecommerce',
    level: 'core',
    prompt:
      'Join the order lines to their products and orders, then report revenue per product category for orders that count (status paid or shipped). Return category and revenue rounded to 2 decimals, biggest first.',
    expectedColumns: ['category', 'revenue'],
    ordering: 'ORDER BY revenue DESC',
    orderMatters: true,
    starter: 'SELECT p.category, SUM(oi.quantity * oi.unit_price) AS revenue\nFROM order_items oi\n',
    reference:
      "SELECT p.category,\n       ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue\nFROM order_items oi\nJOIN products p ON p.id = oi.product_id\nJOIN orders o ON o.id = oi.order_id\nWHERE o.status IN ('paid', 'shipped')\nGROUP BY p.category\nORDER BY revenue DESC;",
    hints: [
      'Start from the order line, which carries quantity and the price actually charged. Join products to get the category, and orders to check the status. Revenue is quantity times unit price, summed per category.',
      "FROM order_items oi\nJOIN products p ON p.id = oi.___\nJOIN orders o ON o.id = oi.___\nWHERE o.status IN ('paid', 'shipped')\nGROUP BY p.category",
      "SELECT p.category, ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue\nFROM order_items oi\nJOIN products p ON p.id = oi.product_id\nJOIN orders o ON o.id = oi.order_id\nWHERE o.status IN ('paid', 'shipped')\nGROUP BY p.category\nORDER BY revenue DESC;\n\nNote the unit_price comes from order_items, not products: the price charged on the day is what revenue means. Using p.price instead is the classic wrong answer here.",
    ],
    walkthrough: [
      'order_items is the grain: one row per product per order.',
      'JOIN products brings in the category for each line.',
      'JOIN orders lets you filter by the status of the parent order.',
      'SUM(quantity * unit_price) is revenue at the line level; SUM over lines per category is category revenue.',
      'Joining orders does not fan out here because order_id is unique per order and each line belongs to exactly one order. Summing orders.total alongside item rows would double count.',
    ],
    concept: {
      title: 'Joins multiply rows',
      points: [
        'INNER JOIN keeps only rows with a match on both sides. A customer with no orders disappears.',
        'A one-to-many join repeats the "one" side once per matching row. Summing a parent-level column after that join double counts.',
        'Join at the grain you want to aggregate, or pre-aggregate the many side in a CTE first.',
      ],
      snippet: 'FROM order_items oi\nJOIN products p  ON p.id = oi.product_id\nJOIN orders   o  ON o.id = oi.order_id',
    },
  },
  {
    id: 'm3c2',
    moduleId: 3,
    title: 'Everyone, including the customers who never bought',
    dataset: 'ecommerce',
    level: 'core',
    prompt:
      'Return every customer with their order count, including customers with zero orders. Return id, name and order_count, highest count first, then by id.',
    expectedColumns: ['id', 'name', 'order_count'],
    ordering: 'ORDER BY order_count DESC, id ASC',
    orderMatters: true,
    starter: 'SELECT u.id, u.name, COUNT(o.id) AS order_count\nFROM users u\n',
    reference:
      'SELECT u.id, u.name, COUNT(o.id) AS order_count\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id\nGROUP BY u.id, u.name\nORDER BY order_count DESC, u.id ASC;',
    hints: [
      'An INNER JOIN would silently drop the customers you are looking for. LEFT JOIN keeps every row from users and fills NULLs where there is no match. Then COUNT the order id, not the star.',
      'FROM users u\nLEFT JOIN orders o ON o.user_id = u.___\nGROUP BY u.id, u.___\nORDER BY order_count DESC, u.id ASC',
      'SELECT u.id, u.name, COUNT(o.id) AS order_count\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id\nGROUP BY u.id, u.name\nORDER BY order_count DESC, u.id ASC;\n\nCOUNT(*) would return 1 for a customer with no orders, because the LEFT JOIN still produces one row with NULLs. COUNT(o.id) returns 0, which is what you mean.',
    ],
    walkthrough: [
      'LEFT JOIN keeps all 28 customers and attaches orders where they exist.',
      'A customer with no orders still gets one output row, with every orders column set to NULL.',
      'COUNT(o.id) ignores that NULL row and returns 0.',
      'GROUP BY u.id, u.name groups per customer. Including name is required in strict dialects.',
      'ORDER BY order_count DESC puts the best customers first, and id breaks ties.',
    ],
    concept: {
      title: 'LEFT JOIN keeps the left side',
      points: [
        'LEFT JOIN returns every row from the left table, matched or not. Unmatched right-side columns come back NULL.',
        'COUNT(*) after a LEFT JOIN counts the phantom row, so count a right-side column instead.',
        'A WHERE condition on a right-side column turns the LEFT JOIN back into an INNER JOIN, because NULL fails the condition. Put it in the ON clause if you need it to filter only the matches.',
      ],
      snippet: 'FROM users u\nLEFT JOIN orders o ON o.user_id = u.id\n-- count(o.id), never count(*)',
    },
  },
  {
    id: 'm3c3',
    moduleId: 3,
    title: 'The anti-join: customers with no orders',
    dataset: 'ecommerce',
    level: 'core',
    prompt:
      'Return the id and name of every customer who has never placed an order, ordered by id. Use a LEFT JOIN and test for the missing match.',
    expectedColumns: ['id', 'name'],
    ordering: 'ORDER BY id ascending',
    orderMatters: true,
    starter: 'SELECT u.id, u.name\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id\n',
    reference:
      'SELECT u.id, u.name\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id\nWHERE o.id IS NULL\nORDER BY u.id ASC;',
    hints: [
      'Keep the LEFT JOIN, then filter to the rows where the right side never matched. If there is no order, every orders column is NULL, so test the order id.',
      'LEFT JOIN orders o ON o.user_id = u.id\nWHERE o.___ IS NULL',
      'SELECT u.id, u.name\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id\nWHERE o.id IS NULL\nORDER BY u.id ASC;\n\nThis is the anti-join. NOT EXISTS does the same job and is often faster on big tables, but the LEFT JOIN version reads well and is the one interviewers ask for.',
    ],
    walkthrough: [
      'The LEFT JOIN produces one row per customer, with NULL order columns where none exist.',
      'WHERE o.id IS NULL keeps exactly the customers with no matching order.',
      'This pattern is called an anti-join: find rows in A with no counterpart in B.',
      'The equivalent NOT EXISTS form is WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id).',
    ],
    concept: {
      title: 'Anti-joins find what is missing',
      points: [
        'Anti-join = LEFT JOIN plus WHERE right.id IS NULL.',
        'NOT EXISTS is the other common form and handles NULLs more safely than NOT IN.',
        'NOT IN with a NULL in the subquery returns nothing at all. That trap has its own challenge in module 4.',
      ],
      snippet: 'FROM users u\nLEFT JOIN orders o ON o.user_id = u.id\nWHERE o.id IS NULL',
    },
  },
  {
    id: 'm3c4',
    moduleId: 3,
    title: 'Self-join: who referred whom',
    dataset: 'ecommerce',
    level: 'core',
    prompt:
      'Return every customer who was referred by another customer, with both names: user_id, customer, referrer_id and referrer, ordered by user_id. A referral_source of "referral" without a referrer id does not count.',
    expectedColumns: ['user_id', 'customer', 'referrer_id', 'referrer'],
    ordering: 'ORDER BY user_id ascending',
    orderMatters: true,
    starter: 'SELECT u.id AS user_id, u.name AS customer\nFROM users u\nJOIN users r ON \n',
    reference:
      'SELECT u.id AS user_id,\n       u.name AS customer,\n       r.id AS referrer_id,\n       r.name AS referrer\nFROM users u\nJOIN users r ON r.id = u.referred_by_user_id\nORDER BY u.id ASC;',
    hints: [
      'The same table appears twice under two aliases: u is the customer, r is the referrer. Join them on u.referred_by_user_id = r.id, which also drops the rows where that column is NULL.',
      'FROM users u\nJOIN users r ON r.___ = u.referred_by_user_id',
      'SELECT u.id AS user_id, u.name AS customer, r.id AS referrer_id, r.name AS referrer\nFROM users u\nJOIN users r ON r.id = u.referred_by_user_id\nORDER BY u.id ASC;\n\nThe INNER JOIN is doing double duty: it matches the pair and it removes everyone with no referrer, because NULL never matches.',
    ],
    walkthrough: [
      'users is aliased twice: u for the customer, r for the referrer.',
      'ON r.id = u.referred_by_user_id pairs each customer with their referrer.',
      'An INNER JOIN drops rows where referred_by_user_id is NULL, which is exactly the filter you want.',
      'Aliases are mandatory here: without them the column names would be ambiguous and SQLite would refuse the query.',
      'This is the pattern behind every hierarchy: employees and managers, categories and parent categories, and recursive CTEs.',
    ],
    concept: {
      title: 'Self-joins need aliases',
      points: [
        'A self-join is the same table joined to itself under two different aliases.',
        'Without aliases every column reference is ambiguous, and SQLite raises "ambiguous column name".',
        'Self-joins handle one level of hierarchy cleanly. For unlimited depth you need a recursive CTE.',
      ],
      snippet: 'FROM users u\nJOIN users r ON r.id = u.referred_by_user_id',
    },
  },
  {
    id: 'm3c5',
    moduleId: 3,
    title: 'UNION ALL: one activity feed',
    dataset: 'ecommerce',
    level: 'stretch',
    prompt:
      "Build a single activity feed: every customer signup and every order, as three columns. event_type is 'signup' or 'order', ref_id is the row id in its own table, event_date is signup_date or created_at. Use UNION ALL and order by event_date, then event_type, then ref_id.",
    expectedColumns: ['event_type', 'ref_id', 'event_date'],
    ordering: 'ORDER BY event_date, event_type, ref_id',
    orderMatters: true,
    starter: "SELECT 'signup' AS event_type, id AS ref_id, signup_date AS event_date\nFROM users\n",
    reference:
      "SELECT 'signup' AS event_type, id AS ref_id, signup_date AS event_date\nFROM users\nUNION ALL\nSELECT 'order' AS event_type, id AS ref_id, created_at AS event_date\nFROM orders\nORDER BY event_date ASC, event_type ASC, ref_id ASC;",
    hints: [
      'Stack two SELECTs with UNION ALL. Both must have the same number of columns in the same order and compatible types. The first SELECT decides the output column names.',
      "SELECT 'signup' AS event_type, id AS ref_id, signup_date AS event_date FROM users\nUNION ___\nSELECT 'order', id, created_at FROM orders",
      "SELECT 'signup' AS event_type, id AS ref_id, signup_date AS event_date\nFROM users\nUNION ALL\nSELECT 'order' AS event_type, id AS ref_id, created_at AS event_date\nFROM orders\nORDER BY event_date ASC, event_type ASC, ref_id ASC;\n\nUNION ALL keeps every row. Plain UNION would deduplicate, and here the same id appears in both tables, so you would lose real events.",
    ],
    walkthrough: [
      "The first SELECT defines the shape: three columns named event_type, ref_id, event_date.",
      "The second SELECT must line up positionally, not by name.",
      'UNION ALL concatenates both result sets without removing duplicates.',
      'ORDER BY applies to the combined result, not to each SELECT. Put it at the very end.',
      'UNION (without ALL) would sort and deduplicate. Since both tables start at id 1, it would silently drop real rows.',
    ],
    concept: {
      title: 'UNION vs UNION ALL',
      points: [
        'UNION ALL appends result sets as-is. UNION appends and then removes duplicate rows, which costs a sort.',
        'Column count and types must match positionally. Names come from the first SELECT.',
        'Default to UNION ALL. Reach for UNION only when you actually need deduplication, and say so in a comment.',
      ],
      snippet: 'SELECT ... FROM a\nUNION ALL\nSELECT ... FROM b\nORDER BY 1;',
    },
  },
];
