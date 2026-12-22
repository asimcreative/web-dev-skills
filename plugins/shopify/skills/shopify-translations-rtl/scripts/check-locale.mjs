#!/usr/bin/env node
// Compares a Shopify theme locale file with the default language. Reads only.
// Usage: node check-locale.mjs locales/en.default.json locales/ar.json
// Exit codes: 0 no errors, 1 errors found, 2 a file could not be read.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

const PLURALS = ['zero', 'one', 'two', 'few', 'many', 'other'];
const MAX_KEYS = 3400;
const MAX_LENGTH = 1000;

// Theme files may contain comments and trailing commas; remove both outside strings.
const parse = (text) => JSON.parse(
  text
    .replace(/^﻿/, '')
    .replace(/"(?:[^"\\]|\\.)*"|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m) => (m[0] === '"' ? m : ''))
    .replace(/"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])/g, (m) => (m === ',' ? '' : m)),
);

function flatten(node, path = '', out = new Map()) {
  for (const [key, value] of Object.entries(node)) {
    const full = path ? `${path}.${key}` : key;
    if (value && typeof value === 'object') {
      const keys = Object.keys(value);
      if (keys.includes('other') && keys.every((k) => PLURALS.includes(k))) out.set(full, value);
      else flatten(value, full, out);
    } else out.set(full, { text: String(value ?? '') });
  }
  return out;
}

const [, , sourceFile, targetFile] = process.argv;
if (!targetFile) {
  console.error('Usage: node check-locale.mjs locales/en.default.json locales/ar.json');
  process.exit(2);
}
let source;
let target;
try {
  source = flatten(parse(readFileSync(sourceFile, 'utf8')));
  target = flatten(parse(readFileSync(targetFile, 'utf8')));
} catch (error) {
  console.error(error.message);
  process.exit(2);
}

const locale = basename(targetFile).replace(/(\.default)?(\.schema)?\.json$/, '');
let categories = ['one', 'other'];
try {
  categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
} catch {
  console.log(`NOTE: "${locale}" is not a language code, plural forms are checked as in English`);
}

const errors = [];
const warnings = [];
const collect = (text, pattern) => [...new Set(text.match(pattern) ?? [])].map((m) => m.replace(/\s+/g, '')).sort().join(' ');
const holders = (entry) => collect(Object.values(entry).join(' '), /\{\{\s*[\w.-]+\s*\}\}/g);
const tags = (entry) => collect(Object.values(entry).join(' '), /<\/?[a-z][a-z0-9]*/gi);

for (const [key, from] of source) {
  const to = target.get(key);
  if (!to) {
    warnings.push(`missing key: ${key}`);
    continue;
  }
  if (holders(from) !== holders(to)) errors.push(`placeholders differ in ${key}: "${holders(from)}" and "${holders(to)}"`);
  if (tags(from) !== tags(to)) errors.push(`HTML tags differ in ${key}`);
  if ('other' in from) {
    if (!('other' in to)) errors.push(`${key} must have plural forms`);
    else {
      const absent = categories.filter((c) => !(c in to));
      if (absent.length > 0) warnings.push(`${key} has no plural form: ${absent.join(', ')}`);
    }
  }
  for (const text of Object.values(to)) {
    if (text.trim() === '') errors.push(`empty text: ${key}`);
    if ([...text].length > MAX_LENGTH) errors.push(`text over ${MAX_LENGTH} characters: ${key}`);
  }
  if (from.text && from.text === to.text && /\p{L}{4}/u.test(from.text.replace(/\{\{.*?\}\}/g, ''))) {
    warnings.push(`same as the source, maybe not translated: ${key}`);
  }
}
for (const key of target.keys()) if (!source.has(key)) warnings.push(`not in the source: ${key}`);
const count = [...target.values()].reduce((sum, entry) => sum + Object.keys(entry).length, 0);
if (count > MAX_KEYS) warnings.push(`${count} texts; a theme locale file may hold ${MAX_KEYS} of its own`);

for (const e of errors) console.log(`ERROR ${e}`);
for (const w of warnings) console.log(`WARNING ${w}`);
console.log(`${target.size} keys in ${basename(targetFile)}, ${source.size} in the source, ${errors.length} errors, ${warnings.length} warnings`);
process.exit(errors.length > 0 ? 1 : 0);
