#!/usr/bin/env node
// Opens a page in headless Chromium and prints what DevTools would show.
// Usage: node capture-page.mjs <url> [seconds]   (run inside a project that has playwright)
import { chromium } from 'playwright';

const [url, seconds = '5'] = process.argv.slice(2);
if (!url || !URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) {
  console.error('Usage: node capture-page.mjs <http(s) url> [seconds]');
  process.exit(2);
}

const started = Date.now();
let problems = 0;
const print = (kind, text) => {
  problems++;
  console.log(`${String(Date.now() - started).padStart(6)}ms  ${kind.padEnd(9)} ${text}`);
};
// Query strings can hold tokens, so print only origin and path.
const short = (u) => { try { const p = new URL(u); return p.origin + p.pathname; } catch { return u; } };

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => print('UNCAUGHT', e.stack ?? String(e)));
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) print(m.type().toUpperCase(), `${m.text()}  (${short(m.location().url)}:${m.location().lineNumber})`);
  });
  page.on('requestfailed', (r) => print('NETFAIL', `${r.method()} ${short(r.url())} ${r.failure()?.errorText ?? ''}`));
  page.on('response', (r) => {
    if (r.status() >= 400) print(`HTTP ${r.status()}`, `${r.request().method()} ${short(r.url())}`);
  });

  await page.goto(url, { waitUntil: 'load', timeout: 30_000 });
  // Add the user's steps here, for example:
  // await page.getByRole('button', { name: 'Pay' }).click();
  await page.waitForTimeout(Number(seconds) * 1000);
} catch (e) {
  print('SCRIPT', e.message.split('\n')[0]);
} finally {
  await browser.close();
}
console.log(problems ? `${problems} problem(s) seen` : 'No errors, warnings or failed requests seen');
process.exitCode = problems ? 1 : 0;
