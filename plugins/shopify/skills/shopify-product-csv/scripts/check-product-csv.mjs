#!/usr/bin/env node
// Checks a Shopify product CSV before import. Reads only. No dependencies.
// Usage: node check-product-csv.mjs products.csv
// Exit codes: 0 no errors, 1 errors found, 2 the file could not be read.
import { readFileSync } from 'node:fs';

const MAX_BYTES = 15 * 1024 * 1024;
const NAMES = {
  handle: ['url handle', 'handle'],
  title: ['title'],
  status: ['status'],
  sku: ['sku', 'variant sku'],
  barcode: ['barcode', 'barcodes', 'variant barcode'],
  price: ['price', 'variant price'],
  compare: ['compare-at price', 'variant compare at price', 'variant compare-at price'],
  policy: ['continue selling when out of stock', 'variant inventory policy'],
  image: ['product image url', 'image src'],
  variantImage: ['variant image url', 'variant image'],
  name1: ['option1 name'],
  value1: ['option1 value'],
  value2: ['option2 value'],
  value3: ['option3 value'],
};

const problems = [];
const add = (level, line, text) => problems.push({ level, line, text });

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let closed = false;
  const endCell = () => {
    row.push(cell);
    cell = '';
    closed = false;
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === ',') endCell();
    else if (c === '\n') endRow();
    else if (c === '\r' && text[i + 1] === '\n') continue;
    else if (c === '"' && cell === '' && !closed) quoted = true;
    else if (c === '"' || closed) {
      add('error', rows.length + 1, 'Illegal quoting: a " inside a field must be doubled and the field quoted. Later rows were not checked');
      return rows;
    } else cell += c;
  }
  if (quoted) add('error', rows.length + 1, 'A quoted field is never closed');
  else if (cell !== '' || closed || row.length > 0) endRow();
  return rows;
}

const file = process.argv[2];
if (!file) {
  console.error('Usage: node check-product-csv.mjs products.csv');
  process.exit(2);
}
let bytes;
let text;
try {
  bytes = readFileSync(file);
  text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
} catch (error) {
  console.error(error instanceof TypeError ? 'The file is not valid UTF-8. Save it as UTF-8 CSV.' : error.message);
  process.exit(2);
}
if (bytes.length > MAX_BYTES) add('error', 1, 'The file is larger than 15 MB; split it between products');

const [header = [], ...rows] = parseCsv(text);
const heads = header.map((h) => h.trim().toLowerCase());
const col = {};
for (const [key, names] of Object.entries(NAMES)) {
  const found = names.filter((n) => heads.includes(n));
  if (found.length > 1) add('error', 1, `Two columns for the same field: ${found.join(' and ')}`);
  col[key] = heads.indexOf(found[0]);
}
heads.forEach((h, i) => {
  if (h !== '' && heads.indexOf(h) !== i) add('error', 1, `Column "${header[i]}" appears twice`);
});
if (col.handle < 0) add('error', 1, 'No "URL handle" or "Handle" column');
if (col.title < 0) add('error', 1, 'No "Title" column; an update needs handle and title');
const hasVariantColumn = ['sku', 'barcode', 'price', 'compare', 'policy'].some((key) => col[key] >= 0);
if (hasVariantColumn && (col.name1 < 0 || col.value1 < 0)) {
  add('warning', 1, 'Variant columns without Option1 name and value: on existing products this replaces all variants with one default variant');
}

const products = new Map();
const skus = new Map();
let records = 0;
rows.forEach((cells, index) => {
  const line = index + 2;
  if (cells.every((c) => c.trim() === '')) return;
  records += 1;
  const get = (key) => (col[key] >= 0 ? (cells[col[key]] ?? '').trim() : '');
  if (cells.length !== header.length) add('error', line, `${cells.length} cells, but the header has ${header.length}`);

  const handle = get('handle');
  if (col.handle >= 0 && handle === '') {
    add('error', line, 'Handle is empty');
    return;
  }
  if (/[^\p{L}\p{M}\p{N}_-]/u.test(handle)) add('warning', line, `Handle "${handle}" has spaces or symbols`);
  let product = products.get(handle);
  if (!product) {
    product = { last: index, combos: new Map() };
    products.set(handle, product);
    if (col.title >= 0 && get('title') === '') add('error', line, `First row of "${handle}" has no title`);
    if (col.status >= 0 && get('status') === '') add('error', line, `"${handle}" has an empty status`);
  } else if (product.last !== index - 1) {
    add('error', line, `Rows of "${handle}" are not together; was the file sorted?`);
  }
  product.last = index;

  for (const key of ['price', 'compare']) {
    const value = get(key);
    if (value !== '' && !/^\d+(\.\d+)?$/.test(value)) {
      add('error', line, `${header[col[key]]} "${value}" is not a plain number`);
    }
  }
  const compare = Number(get('compare'));
  if (compare > 0 && compare < Number(get('price'))) add('warning', line, 'Compare-at price is lower than the price');
  if (/^\d+([.,]\d+)?e\+?\d+$/i.test(get('barcode'))) {
    add('error', line, `Barcode "${get('barcode')}" was damaged by a spreadsheet`);
  }
  if (get('status') !== '' && !/^(active|draft|archived)$/i.test(get('status'))) {
    add('error', line, `Status "${get('status')}" is not active, draft or archived`);
  }
  if (get('policy') !== '' && !/^(deny|continue)$/i.test(get('policy'))) {
    add('error', line, `"${header[col.policy]}" must be deny or continue`);
  }
  for (const key of ['image', 'variantImage']) {
    if (get(key) !== '' && !/^https?:\/\/\S+$/i.test(get(key))) {
      add('error', line, `${header[col[key]]} is not a public web address`);
    }
  }

  const values = [get('value1'), get('value2'), get('value3')];
  if (values.some((v) => v !== '')) {
    const combo = JSON.stringify(values).toLowerCase();
    if (product.combos.has(combo)) add('error', line, `Options are not unique: same values as row ${product.combos.get(combo)}`);
    else product.combos.set(combo, line);
  }
  const sku = get('sku').toLowerCase();
  if (sku !== '') {
    if (skus.has(sku)) add('warning', line, `SKU "${get('sku')}" is also on row ${skus.get(sku)}`);
    else skus.set(sku, line);
  }
});

problems.sort((a, b) => a.line - b.line);
for (const p of problems) console.log(`${p.level.toUpperCase()} row ${p.line}: ${p.text}`);
const errors = problems.filter((p) => p.level === 'error').length;
console.log(`${products.size} products, ${records} rows, ${errors} errors, ${problems.length - errors} warnings`);
process.exit(errors > 0 ? 1 : 0);
