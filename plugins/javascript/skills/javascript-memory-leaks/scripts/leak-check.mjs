#!/usr/bin/env node
// Repeats one action and prints heap, DOM node and listener counts after forced GC.
// Usage: node leak-check.mjs <url> [rounds]   (run inside a project that has playwright)
import { chromium } from 'playwright';

// Edit this: do something that ends in the same state it started in.
async function action(page) {
  await page.getByRole('button', { name: 'Open' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
}

const [url, count = '30'] = process.argv.slice(2);
const rounds = Number(count);
if (!url || !URL.canParse(url) || !Number.isInteger(rounds) || rounds < 10) {
  console.error('Usage: node leak-check.mjs <url> [rounds, 10 or more]');
  process.exit(2);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'load' });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('HeapProfiler.enable');

  const measure = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const read = (name) => metrics.find((m) => m.name === name).value;
    return { heapKB: Math.round(read('JSHeapUsedSize') / 1024), nodes: read('Nodes'), listeners: read('JSEventListeners') };
  };

  const warmUp = 5;
  let base;
  const step = Math.max(1, Math.floor(rounds / 6));
  for (let i = 1; i <= rounds; i++) {
    await action(page);
    if (i === warmUp) base = await measure();
    if (i % step === 0 || i === rounds) console.log(`round ${i}`, await measure());
  }
  const last = await measure();
  const per = (key) => (last[key] - base[key]) / (rounds - warmUp);
  console.log(`growth per round after warm-up: ${per('heapKB').toFixed(1)} KB, ${per('nodes').toFixed(1)} nodes, ${per('listeners').toFixed(1)} listeners`);
  process.exitCode = per('nodes') >= 1 || per('listeners') >= 1 ? 1 : 0;
} finally {
  await browser.close();
}
