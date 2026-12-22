#!/usr/bin/env node
// WCAG contrast check. Usage: node contrast.mjs "#text/#background[@minimum]" ...
const pairs = process.argv.slice(2);
if (!pairs.length) {
  console.error('Usage: node contrast.mjs "#59636e/#ffffff" "#8a94a0/#ffffff@3"');
  process.exit(2);
}
const parse = (hex) => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`"${hex}" is not a 3 or 6 digit hex color (flatten transparent colors first)`);
  const full = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
};
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
let bad = 0;
for (const pair of pairs) {
  try {
    const [colors, min = '4.5'] = pair.split('@');
    const [fg, bg] = colors.split('/');
    const need = Number(min);
    if (!fg || !bg || !(need > 0)) throw new Error(`"${pair}" is not in the form #text/#background@minimum`);
    const [lo, hi] = [luminance(parse(fg)), luminance(parse(bg))].sort((a, b) => a - b);
    const ratio = (hi + 0.05) / (lo + 0.05);
    const ok = ratio >= need;
    if (!ok) bad = 1;
    // Round down, so 4.499 is never shown as a passing 4.5.
    console.log(`${ok ? 'pass' : 'FAIL'}  ${(Math.floor(ratio * 100) / 100).toFixed(2)}:1  needs ${need}  ${colors}`);
  } catch (e) {
    bad = 1;
    console.error(`error  ${e.message}`);
  }
}
process.exit(bad);
