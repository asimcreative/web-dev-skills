#!/usr/bin/env node
// Checks a Shopify URL redirect CSV before import. Reads only. No dependencies.
// Usage: node check-redirects.mjs redirects.csv [old-urls.txt]
//   redirects.csv  columns "Redirect from" and "Redirect to"
//   old-urls.txt   one old URL or path per line; reports the ones with no redirect
// Exit codes: 0 no errors, 1 errors found, 2 the file could not be read.
import { readFileSync } from 'node:fs';

const RESERVED = ['apps', 'application', 'cart', 'carts', 'orders', 'services', 'shop', 'a', 'community', 'tools'];
const FIXED = new Set(['/products', '/collections', '/collections/all', '/collections/vendors', '/collections/types']);

function parseCsv(text) {
  const rows = [];
  const cell = /(?:"((?:[^"]|"")*)"|([^,"\r\n]*))(,|\r?\n|$)/y;
  let row = [];
  while (cell.lastIndex < text.length) {
    const at = cell.lastIndex;
    const match = cell.exec(text);
    if (!match) throw new Error(`Bad quoting near "${text.slice(at, at + 40)}"`);
    row.push((match[1] ?? match[2]).replaceAll('""', '"').trim());
    if (match[3] !== ',') {
      rows.push(row);
      row = [];
    }
  }
  if (row.length > 0) rows.push([...row, '']);
  return rows;
}

const toPath = (value) => {
  const path = value.replace(/^https?:\/\/[^/?#]+/i, '').replace(/[?#].*$/, '') || '/';
  return path.length > 1 ? path.replace(/\/+$/, '') || '/' : path;
};

const [, , file, oldFile] = process.argv;
if (!file) {
  console.error('Usage: node check-redirects.mjs redirects.csv [old-urls.txt]');
  process.exit(2);
}
let rows;
let oldUrls = [];
try {
  rows = parseCsv(readFileSync(file, 'utf8').replace(/^﻿/, ''));
  if (oldFile) oldUrls = readFileSync(oldFile, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
} catch (error) {
  console.error(error.message);
  process.exit(2);
}

const heads = (rows[0] ?? []).map((h) => h.toLowerCase());
const fromCol = heads.indexOf('redirect from');
const toCol = heads.indexOf('redirect to');
if (fromCol < 0 || toCol < 0) {
  console.error('The header must be: Redirect from,Redirect to');
  process.exit(2);
}

const problems = [];
const add = (level, line, text) => problems.push({ level, line, text });
const map = new Map();
let toHome = 0;

rows.slice(1).forEach((cells, index) => {
  const line = index + 2;
  if (cells.every((c) => c === '')) return;
  const from = cells[fromCol] ?? '';
  const to = cells[toCol] ?? '';
  if (!from.startsWith('/')) return add('error', line, `"${from}" must be a path that starts with /`);
  if (!/^(\/(?!\/)|https?:\/\/)/i.test(to)) return add('error', line, `Target "${to}" must be a path or a full URL`);
  if (/[?#]/.test(from)) add('warning', line, `"${from}" has a query string or fragment, which may not match`);

  const path = toPath(from);
  if (path === '/') return add('error', line, 'The home page cannot be redirected');
  if (RESERVED.includes(path.split('/')[1].toLowerCase()) || FIXED.has(path.toLowerCase())) {
    return add('error', line, `"${path}" is a path that Shopify does not redirect`);
  }
  if (/^\/collections\/[^/]+\/(?!products(\/|$))/i.test(path)) add('error', line, `"${path}" is read as a tag filter and cannot be redirected`);

  const target = toPath(to);
  const external = /^https?:/i.test(to);
  if (!external && target === path) add('error', line, `"${path}" redirects to itself`);
  else if (!external && path.replace(/\.html?$/i, '') === target) {
    add('error', line, `"${path}" to the same URL without .html cannot be redirected`);
  }
  const key = path.toLowerCase();
  if (map.has(key)) add('error', line, `"${path}" is already on row ${map.get(key).line}`);
  else map.set(key, { line, target: external ? null : target.toLowerCase() });
  if (target === '/') toHome += 1;
  return undefined;
});

for (const [path, { line, target }] of map) {
  if (target !== null && target !== path && map.has(target)) {
    const loop = map.get(target).target === path;
    add('error', line, `${loop ? 'Loop' : 'Chain'}: "${path}" goes to "${target}", which is redirected on row ${map.get(target).line}`);
  }
}
if (map.size > 100_000) add('error', 1, `${map.size} redirects; the limit is 100,000 below the Plus plan`);
if (toHome > 0 && toHome / map.size > 0.1) {
  add('warning', 1, `${toHome} of ${map.size} redirects go to the home page; map them to the closest real page`);
}

const missing = [...new Set(oldUrls.map(toPath))].filter((path) => path !== '/' && !map.has(path.toLowerCase()));
problems.sort((a, b) => a.line - b.line);
for (const p of problems) console.log(`${p.level.toUpperCase()} row ${p.line}: ${p.text}`);
for (const path of missing) console.log(`NOT COVERED: ${path}`);
const errors = problems.filter((p) => p.level === 'error').length;
console.log(`${map.size} redirects, ${errors} errors, ${problems.length - errors} warnings, ${missing.length} old URLs not covered`);
process.exit(errors > 0 ? 1 : 0);
