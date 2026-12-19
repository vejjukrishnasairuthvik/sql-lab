import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import puppeteer from 'puppeteer-core';

const PORT = 4174;
const URL = `http://localhost:${PORT}/`;
const server = spawn('node_modules/.bin/vite', ['preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(URL)).ok) return true;
    } catch {}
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
    await page.keyboard.type(line);
    await page.keyboard.press('Enter');
  }
}
let browser;
try {
  if (!(await waitForServer())) throw new Error('server did not start');
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'], defaultViewport: { width: 1600, height: 1000 } });
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto(URL, { waitUntil: 'networkidle2' });
  await page.waitForSelector('.cm-editor');

  // jump to a join challenge on the ecommerce dataset
  await page.evaluate(() => {
    const items = [...document.querySelectorAll('.rail-item')];
    const target = items.find((i) => i.textContent.includes('anti-join'));
    target.click();
  });
  await sleep(600);
  const title = await page.$eval('.lesson-title', (e) => e.textContent);
  console.log('challenge switched to:', title);

  // wrong query: INNER JOIN instead of LEFT JOIN anti-join
  await typeIntoEditor(page, 'SELECT u.id, u.name\nFROM users u\nJOIN orders o ON o.user_id = u.id\nORDER BY u.id ASC;');
  await page.click('.learn .editor-bar .btn.accent');
  await page.waitForSelector('.grade.fail', { timeout: 15000 });
  console.log('fail headline:', await page.$eval('.grade-headline', (e) => e.textContent));
  console.log('fail reasons:', await page.$$eval('.grade-reasons li', (l) => l.map((x) => x.textContent)));
  console.log('diff rows rendered:', await page.$$eval('.diff-rows li', (l) => l.length));
  await sleep(300);
  await page.screenshot({ path: '/downloads/tmp-fail.png' });

  // hints
  await page.click('.tabs .tab:nth-child(3)');
  await page.waitForSelector('.hint');
  await page.click('.hints > .btn.ghost');
  await sleep(200);
  const revealed = await page.$$eval('.hint.open', (h) => h.length);
  console.log('hints revealed after one click:', revealed);
  await page.screenshot({ path: '/downloads/tmp-hints.png' });

  // schema tab on the same dataset
  await page.click('.tabs .tab:nth-child(2)');
  await page.waitForSelector('.schema-table-head');
  const tables = await page.$$eval('.schema-table-head .mono', (e) => e.map((x) => x.textContent));
  console.log('schema tables:', tables.join(', '));

  // correct query
  await page.click('.tabs .tab:nth-child(1)');
  await typeIntoEditor(page, 'SELECT u.id, u.name\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id\nWHERE o.id IS NULL\nORDER BY u.id ASC;');
  await page.click('.learn .editor-bar .btn.accent');
  await page.waitForSelector('.grade.pass', { timeout: 15000 });
  console.log('pass headline:', await page.$eval('.grade-headline', (e) => e.textContent));
  const solvedCount = await page.$eval('.stats .stat strong', (e) => e.textContent);
  console.log('solved counter now:', solvedCount);

  // persistence: reload and check the solved mark survived
  await page.reload({ waitUntil: 'networkidle2' });
  await page.waitForSelector('.cm-editor');
  const solvedAfterReload = await page.$eval('.stats .stat strong', (e) => e.textContent);
  console.log('solved counter after reload:', solvedAfterReload);
  const draft = await page.evaluate(() => document.querySelector('.cm-content')?.textContent ?? '');
  console.log('draft restored after reload:', draft.includes('LEFT JOIN orders'));

  console.log('errors:', errs.length, errs.join(' | '));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
