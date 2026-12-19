/**
 * Headless smoke test: boots the production build in Chrome, solves one
 * challenge through the real UI, opens the sandbox, and fails on any console
 * error or unhandled page error.
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';

const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const REFERENCE = `SELECT id, name, price
FROM products
WHERE category = 'Audio' AND price > 100
ORDER BY price ASC;`;

const SANDBOX_SQL = `SELECT category,
       COUNT(*) AS products,
       ROUND(AVG(price), 2) AS avg_price
FROM products
GROUP BY category
ORDER BY products DESC, category;`;

async function waitForServer(timeoutMs = 40000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(URL);
      if (res.ok) return true;
    } catch {
      /* not up yet */
    }
    await sleep(300);
  }
  return false;
}

async function typeIntoEditor(page, text) {
  await page.click('.cm-content');
  await page.keyboard.down('Control');
  await page.keyboard.press('KeyA');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  for (const line of text.split('\n')) {
    await page.keyboard.type(line, { delay: 0 });
    await page.keyboard.press('Enter');
  }
}

const server = spawn('node_modules/.bin/vite', ['preview', '--port', String(PORT), '--strictPort'], {
  cwd: process.cwd(),
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d.toString()));
server.stderr.on('data', (d) => (serverLog += d.toString()));

const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];
let browser;

try {
  if (!(await waitForServer())) {
    console.error('preview server did not start:\n' + serverLog);
    process.exit(1);
  }
  console.log(`preview server up on ${URL}`);

  browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1600,1000'],
    defaultViewport: { width: 1600, height: 1000 },
  });
  const page = await browser.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('requestfailed', (req) => failedRequests.push(`${req.url()} :: ${req.failure()?.errorText}`));

  await page.goto(URL, { waitUntil: 'networkidle2' });
  await page.waitForSelector('.cm-editor', { timeout: 20000 });
  console.log('editor mounted');

  await page.click('.tabs .tab:nth-child(2)');
  await page.waitForSelector('.schema-table-head', { timeout: 10000 });
  const tableNames = await page.$$eval('.schema-table-head .mono', (els) => els.map((e) => e.textContent));
  console.log('schema explorer tables:', tableNames.join(', '));
  await page.click('.tabs .tab:nth-child(1)');

  await typeIntoEditor(page, REFERENCE);
  await page.click('.editor-bar .btn.accent');
  await page.waitForSelector('.grade.pass', { timeout: 20000 });
  const headline = await page.$eval('.grade-headline', (el) => el.textContent);
  console.log('grade result:', headline);
  const rows = await page.$eval('.results-meta strong', (el) => el.textContent);
  console.log('rows returned:', rows);
  await sleep(400);
  await page.screenshot({ path: '/downloads/sql-lab-challenge.png' });
  console.log('screenshot: /downloads/sql-lab-challenge.png');

  await page.click('.routes .route:nth-child(2)');
  await page.waitForSelector('.sandbox .cm-editor', { timeout: 15000 });
  await typeIntoEditor(page, SANDBOX_SQL);
  await page.click('.sandbox .editor-bar .btn.primary');
  await page.waitForSelector('.sandbox table.results tbody tr', { timeout: 15000 });
  const sandboxRows = await page.$$eval('.sandbox table.results tbody tr', (r) => r.length);
  console.log('sandbox rows:', sandboxRows);
  await sleep(300);
  await page.screenshot({ path: '/downloads/sql-lab-sandbox.png' });
  console.log('screenshot: /downloads/sql-lab-sandbox.png');

  // Error translator: a broken query must show a plain-English hint
  await page.click('.routes .route:nth-child(1)');
  await page.waitForSelector('.learn .cm-editor', { timeout: 15000 });
  await typeIntoEditor(page, 'SELECT id, nmae FROM products;');
  await page.click('.learn .editor-bar .btn.primary');
  await page.waitForSelector('.error-box', { timeout: 15000 });
  const hint = await page.$eval('.error-hint', (el) => el.textContent);
  const raw = await page.$eval('.error-raw', (el) => el.textContent);
  console.log('error translator:', hint);
  console.log('raw error:', raw);

  await page.click('.topbar .btn.icon');
  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  console.log('theme after toggle:', theme);
  await sleep(300);
  await page.screenshot({ path: '/downloads/sql-lab-light.png' });
  console.log('screenshot: /downloads/sql-lab-light.png');

  const bundle = await page.evaluate(() => {
    const entries = performance.getEntriesByType('resource').map((e) => e.name);
    return entries.filter((n) => n.includes('/assets/')).map((n) => n.split('/').pop());
  });
  console.log('assets loaded:', bundle.join(', '));

  console.log('\nconsole errors:', consoleErrors.length);
  consoleErrors.forEach((e) => console.log('  ERR ' + e));
  console.log('page errors:', pageErrors.length);
  pageErrors.forEach((e) => console.log('  ERR ' + e));
  console.log('failed requests:', failedRequests.length);
  failedRequests.forEach((e) => console.log('  ERR ' + e));

  if (consoleErrors.length || pageErrors.length || failedRequests.length) {
    console.log('\nSMOKE TEST FAILED');
    process.exitCode = 1;
  } else {
    console.log('\nSMOKE TEST PASSED - zero console errors, sql.js initialised, grading works in the browser');
  }
} catch (err) {
  console.error('SMOKE TEST ERROR:', err);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
