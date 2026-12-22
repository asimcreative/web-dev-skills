#!/usr/bin/env node
// Static checks for a built HTML email. Usage: node check-email.mjs email.html [...]
// Exit code 1 if any error is found. Warnings do not fail the run.
import { readFileSync } from 'node:fs';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Usage: node check-email.mjs dist/order-confirmation.html');
  process.exit(2);
}

let failed = 0;
for (const file of files) {
  let html;
  try { html = readFileSync(file, 'utf8'); } catch (e) { console.error(`${file}: ${e.message}`); failed = 1; continue; }
  const errors = [];
  const warnings = [];
  const kb = Buffer.byteLength(html) / 1024;

  if (kb > 100) errors.push(`HTML is ${kb.toFixed(1)} KB. Gmail clips messages from about 102 KB, hiding the footer and unsubscribe link`);
  else if (kb > 80) warnings.push(`HTML is ${kb.toFixed(1)} KB. Gmail clips from about 102 KB, and template data may add more`);

  const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
  const styleChars = styles.reduce((n, s) => n + s.length, 0);
  if (styleChars > 16384) errors.push(`<style> blocks hold ${styleChars} characters. Gmail drops blocks past 16,384 characters in total`);
  styles.forEach((css, i) => {
    if (/:(is|where)\(|:not\([^)]*,/.test(css)) errors.push(`<style> block ${i + 1} uses :is(), :where() or :not() with a list. Gmail drops the whole block`);
    if (/@media[^{]*\(\s*[a-z-]+\s*[<>]=?/i.test(css)) errors.push(`<style> block ${i + 1} uses media range syntax such as (width >= 600px). Gmail drops the whole block; use (max-width: 600px)`);
    if (/@import/i.test(css)) errors.push(`<style> block ${i + 1} uses @import, which most clients remove`);
    if (/--[a-z0-9-]+\s*:/i.test(css)) warnings.push(`<style> block ${i + 1} declares custom properties; Gmail and Outlook ignore them`);
  });
  if (/<link\b[^>]*rel=["']?stylesheet/i.test(html)) errors.push('External stylesheet <link>: most clients remove it. Inline the CSS');

  const inline = [...html.matchAll(/\sstyle=["']([^"']*)["']/gi)].map((m) => m[1]);
  if (styles.length && inline.length < 5) warnings.push('Few inline styles. Gmail with non-Google accounts and some other clients ignore <style>; inline the CSS');
  if (inline.some((s) => /display\s*:\s*(flex|grid)|position\s*:\s*(absolute|fixed)/i.test(s))) errors.push('Inline flex, grid or absolute positioning: classic Outlook ignores it and Gmail lists it as unsupported. Use tables');

  for (const [img] of html.matchAll(/<img\b[^>]*>/gi)) {
    const src = (img.match(/\ssrc=["']([^"']*)["']/i) ?? [])[1] ?? '';
    if (!/\salt=/i.test(img)) errors.push(`<img> without alt: ${src.slice(0, 60)}`);
    if (!/\swidth=/i.test(img)) warnings.push(`<img> without a width attribute; classic Outlook shows it at full size: ${src.slice(0, 60)}`);
    if (/^data:/i.test(src)) errors.push('Image embedded as a data URI; Gmail and many other clients do not show these');
    else if (src && !/^(https:|cid:|\{\{|\{%|%%|\*\|)/i.test(src)) errors.push(`Image source is not an absolute https URL: ${src.slice(0, 60)}`);
  }
  for (const [, href] of html.matchAll(/<a\b[^>]*\shref=["']([^"']*)["']/gi)) {
    if (/^(\/|\.\.?\/|#)/.test(href)) errors.push(`Relative link will not work in an email: ${href.slice(0, 60)}`);
    if (/^javascript:/i.test(href)) errors.push('javascript: link');
  }
  if (/<(script|form|iframe|video|svg)\b/i.test(html)) warnings.push('Contains script, form, iframe, video or inline svg; most clients strip or ignore these');
  if (!/<html\b[^>]*\slang=/i.test(html)) warnings.push('<html> has no lang attribute; screen readers may use the wrong voice');
  if (!/<title>[^<]+<\/title>/i.test(html)) warnings.push('No <title>; some clients and screen readers show it');
  for (const [table] of html.matchAll(/<table\b[^>]*>/gi)) {
    if (!/role=["']presentation["']/i.test(table) && !/<th\b/i.test(html)) { warnings.push('Layout tables without role="presentation" are read as data tables'); break; }
  }
  if (!/unsubscribe|\{\{\s*unsubscribe|%unsubscribe|\*\|UNSUB\|\*/i.test(html)) warnings.push('No unsubscribe link found. Required for marketing email; fine for receipts');

  console.log(`${file}  ${kb.toFixed(1)} KB, ${styleChars} style characters`);
  for (const e of errors) console.log(`  error    ${e}`);
  for (const w of warnings) console.log(`  warning  ${w}`);
  if (errors.length) failed = 1;
}
process.exit(failed);
