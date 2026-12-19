import { CITY_COUNTRY } from './geo';
import { Gen, dateAt, dateTimeAt } from './sqlgen';
import type { Cell, DatasetDef, Variant } from './types';

const NAMES = [
  'Aarav Menon', 'Priya Raghavan', 'Daniel Okafor', 'Mei Lin', 'Sofia Alvarez',
  'Rohit Bhat', 'Hannah Weiss', 'Karthik Iyer', 'Amara Nwosu', 'Lucas Fontaine',
  'Nisha Patel', 'Tomas Novak', 'Grace Kim', 'Aditya Rao', 'Elena Petrova',
  'Samuel Adeyemi', 'Divya Krishnan', 'Owen Fitzgerald', 'Farah Haddad', 'Vikram Shetty',
  'Clara Jensen', 'Ibrahim Suleiman', 'Ananya Bose', 'Peter Lindqvist', 'Zara Qureshi',
  'Manoj Verma', 'Julia Moreno', 'Siddharth Nair', 'Chloe Dubois', 'Rahul Deshmukh',
];
const REFERRALS = ['organic', 'google', 'referral', 'linkedin', 'newsletter'];

const PRODUCTS: Array<[string, string, number, number | null, number]> = [
  ['AeroBuds Pro', 'Audio', 149.0, 42, 0],
  ['AeroBuds Lite', 'Audio', 59.0, 120, 0],
  ['StudioMax Headphones', 'Audio', 299.0, 18, 0],
  ['Pulse Soundbar', 'Audio', 219.5, 0, 0],
  ['Trail Watch S2', 'Wearables', 249.0, 33, 0],
  ['Trail Watch SE', 'Wearables', 179.0, 65, 0],
  ['FitBand Mini', 'Wearables', 49.99, 210, 0],
  ['Nimbus Smart Hub', 'Home', 129.0, 27, 0],
  ['Nimbus Plug 4-pack', 'Home', 39.5, null, 0],
  ['Lumen Bulb Duo', 'Home', 29.0, 88, 0],
  ['Halo Air Purifier', 'Home', 349.0, 9, 0],
  ['Vector Laptop Stand', 'Computing', 69.0, 54, 0],
  ['Vector Mechanical Keyboard', 'Computing', 189.0, 21, 0],
  ['Vector 4K Webcam', 'Computing', 129.0, 0, 1],
  ['Orbit Mouse', 'Accessories', 45.0, 140, 0],
  ['Orbit USB-C Dock', 'Accessories', 159.0, 12, 0],
  ['Guard Sleeve 14"', 'Accessories', 35.0, 76, 0],
  ['Loop Cable Kit', 'Accessories', 19.99, null, 1],
];

const STATUSES = ['paid', 'shipped', 'shipped', 'paid', 'cancelled', 'pending', 'refunded'];
const CHANNELS = ['web', 'app', 'marketplace'];

export function buildEcommerce(variant: Variant): DatasetDef {
  const g = new Gen(variant === 'visible' ? 20250119 : 771203);
  const hidden = variant === 'hidden';
  const userCount = hidden ? 30 : 28;

  const userRows: Cell[][] = [];
  for (let i = 1; i <= userCount; i++) {
    const name = NAMES[(i - 1) % NAMES.length];
    const place = g.pick(CITY_COUNTRY);
    const city: Cell = hidden && i % 11 === 0 ? null : place[0];
    const referral: Cell = g.chance(hidden ? 0.34 : 0.24) ? null : g.pick(REFERRALS);
    const referredBy: Cell = i > 6 && g.chance(0.32) ? g.int(1, i - 1) : null;
    userRows.push([
      i,
      name,
      `${name.toLowerCase().replace(/[^a-z]+/g, '.')}${i}@example.com`,
      city,
      place[1],
      dateAt('2024-11-01', g.int(0, 200)),
      referral,
      g.chance(hidden ? 0.28 : 0.18) ? 0 : 1,
      referredBy,
    ]);
  }
  if (hidden) {
    // two extra rows that break naive assumptions: a twin name and a referral with no referrer id
    userRows.push([userCount + 1, 'Aarav Menon', 'aarav.twin@example.com', 'Bengaluru', 'IN', '2025-02-14', 'referral', 1, null]);
    userRows.push([userCount + 2, 'Test User', 'test.user@example.com', null, 'IN', '2025-03-02', null, 0, null]);
  }

  const productRows: Cell[][] = PRODUCTS.map((p, idx) => [
    idx + 1,
    p[0],
    p[1],
    p[2],
    p[3],
    p[4],
  ]);
  if (hidden) {
    // tie prices across categories and a product that never sells
    productRows.push([19, 'AeroBuds Pro Max', 'Audio', 149.0, 15, 0]);
    productRows.push([20, 'Ghost Product', 'Home', 149.0, null, 0]);
  }

  const activeUsers = userRows.filter((u) => Number(u[7]) === 1).length;
  // every 13th customer never places an order: the anti-join challenges need them
  const neverOrdered = userRows.map((u) => Number(u[0])).filter((id) => id % 13 === 0);
  const buyers = userRows.map((u) => Number(u[0])).filter((id) => !neverOrdered.includes(id));
  const orderCount = hidden ? 152 : 140;
  const orderRows: Cell[][] = [];
  const itemRows: Cell[][] = [];
  let itemId = 1;
  for (let oid = 1; oid <= orderCount; oid++) {
    const userId = hidden && oid % 17 === 0 ? userCount + 2 : g.pick(buyers);
    const dayOffset = g.int(0, 180);
    const createdAt = dateTimeAt('2025-01-01', dayOffset, g.int(6, 22), g.int(0, 59));
    const status = g.pick(STATUSES);
    const channel = g.pick(CHANNELS);
    const shippedAt: Cell = status === 'shipped' || status === 'paid' ? dateTimeAt('2025-01-01', dayOffset + g.int(1, 4), g.int(8, 19)) : null;
    const lineCount = hidden && oid % 23 === 0 ? 0 : g.int(1, 4);
    let total = 0;
    const used: number[] = [];
    for (let l = 0; l < lineCount; l++) {
      let pid = g.int(1, PRODUCTS.length);
      let guard = 0;
      while (used.includes(pid) && guard++ < 8) pid = g.int(1, PRODUCTS.length);
      used.push(pid);
      const qty = g.int(1, 3);
      const basePrice = PRODUCTS[pid - 1][2];
      const unitPrice = Math.round(basePrice * (g.chance(0.15) ? 0.9 : 1) * 100) / 100;
      total += qty * unitPrice;
      itemRows.push([itemId++, oid, pid, qty, unitPrice]);
    }
    orderRows.push([oid, userId, status, channel, createdAt, shippedAt, Math.round(total * 100) / 100]);
  }
  if (hidden) {
    // deliberate tie: two orders with identical totals and identical status
    orderRows.push([orderCount + 1, 3, 'paid', 'web', '2025-03-11 10:00:00', '2025-03-12 09:00:00', 299.0]);
    orderRows.push([orderCount + 2, 4, 'paid', 'web', '2025-03-12 10:00:00', '2025-03-13 09:00:00', 299.0]);
    itemRows.push([itemId++, orderCount + 1, 3, 1, 299.0]);
    itemRows.push([itemId++, orderCount + 2, 3, 1, 299.0]);
  }

  return {
    key: 'ecommerce',
    label: 'E-commerce & Orders',
    tagline: 'users · products · orders · order_items',
    story:
      `A direct-to-consumer electronics store. ${userRows.length} customers, ${productRows.length} products, ` +
      `${orderRows.length} orders across six months and ${itemRows.length} order lines. ` +
      `${activeUsers} customers are active, some never ordered, some ordered once and vanished.`,
    tables: [
      {
        name: 'users',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'name', type: 'TEXT' },
          { name: 'email', type: 'TEXT' },
          { name: 'city', type: 'TEXT', nullable: true, note: 'some customers never gave a city' },
          { name: 'country', type: 'TEXT' },
          { name: 'signup_date', type: 'TEXT' },
          { name: 'referral_source', type: 'TEXT', nullable: true, note: 'NULL means direct / unknown' },
          { name: 'is_active', type: 'INTEGER', note: '1 active, 0 dormant' },
          { name: 'referred_by_user_id', type: 'INTEGER', nullable: true, ref: 'users.id' },
        ],
        rows: userRows,
      },
      {
        name: 'products',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'name', type: 'TEXT' },
          { name: 'category', type: 'TEXT' },
          { name: 'price', type: 'REAL' },
          { name: 'stock', type: 'INTEGER', nullable: true, note: 'NULL means stock not tracked' },
          { name: 'is_discontinued', type: 'INTEGER' },
        ],
        rows: productRows,
      },
      {
        name: 'orders',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'user_id', type: 'INTEGER', ref: 'users.id' },
          { name: 'status', type: 'TEXT', note: 'paid · shipped · cancelled · pending · refunded' },
          { name: 'channel', type: 'TEXT', note: 'web · app · marketplace' },
          { name: 'created_at', type: 'TEXT' },
          { name: 'shipped_at', type: 'TEXT', nullable: true },
          { name: 'total', type: 'REAL' },
        ],
        rows: orderRows,
      },
      {
        name: 'order_items',
        columns: [
          { name: 'id', type: 'INTEGER', pk: true },
          { name: 'order_id', type: 'INTEGER', ref: 'orders.id' },
          { name: 'product_id', type: 'INTEGER', ref: 'products.id' },
          { name: 'quantity', type: 'INTEGER' },
          { name: 'unit_price', type: 'REAL', note: 'price actually charged, may differ from products.price' },
        ],
        rows: itemRows,
      },
    ],
  };
}
