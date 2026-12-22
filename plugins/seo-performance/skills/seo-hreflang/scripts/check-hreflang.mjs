#!/usr/bin/env node
// Checks hreflang sets in HTML: self reference, return links, codes, status, canonical and noindex.
// Usage: node check-hreflang.mjs https://example.com/en/page [more URLs]   (alternates are followed one step)
const start = process.argv.slice(2);
if (!start.length || !start.every((u) => URL.canParse(u))) { console.error('Usage: node check-hreflang.mjs URL [URL ...]'); process.exit(2); }

const regions = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const languages = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' });
function codeProblem(code) {
  if (code.toLowerCase() === 'x-default') return null;
  const m = code.match(/^([a-z]{2})(?:-(hans|hant))?(?:-([a-z]{2}))?$/i);
  if (!m) return 'use an ISO 639-1 language and optional ISO 3166-1 country';
  if (!languages.of(m[1].toLowerCase())) return `unknown language ${m[1]}`;
  const region = m[3]?.toUpperCase();
  if (region && (['UK', 'EU', 'UN'].includes(region) || !regions.of(region))) return `unsupported country ${region}${region === 'UK' ? ', use GB' : ''}`;
  return null;
}
const decode = (s) => s.replaceAll('&amp;', '&').replaceAll('&#38;', '&');
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map((m) => [m[1].toLowerCase(), decode(m[2] ?? m[3] ?? m[4])]));

const problems = [];
const pages = new Map();
async function load(url) {
  if (pages.has(url)) return pages.get(url);
  const page = { status: 0, alternates: [], canonical: null, noindex: false };
  pages.set(url, page);
  try {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'hreflang-check/1.0' } });
    page.status = res.status;
    const html = (await res.text()).replace(/<!--[\s\S]*?-->/g, '');
    page.noindex = /noindex/i.test(res.headers.get('x-robots-tag') ?? '');
    for (const [tag] of html.matchAll(/<(?:link|meta)\b[^>]*>/gi)) {
      const a = attributes(tag);
      const rel = (a.rel ?? '').toLowerCase().split(/\s+/);
      if (rel.includes('alternate') && a.hreflang) page.alternates.push({ code: a.hreflang, href: a.href ?? '' });
      if (rel.includes('canonical')) page.canonical = a.href && URL.canParse(a.href, url) ? new URL(a.href, url).href : a.href;
      if (/^(robots|googlebot)$/i.test(a.name ?? '') && /noindex|none/i.test(a.content ?? '')) page.noindex = true;
    }
  } catch (error) { problems.push(`${url}: request failed: ${error.cause?.code ?? error.name}`); }
  return page;
}

for (const input of start) {
  const url = new URL(input).href;
  const page = await load(url);
  if (!page.alternates.length) { problems.push(`${url}: status ${page.status}, no hreflang links in the HTML (check headers and sitemap too)`); continue; }
  const codes = new Map();
  for (const { code, href } of page.alternates) {
    const bad = codeProblem(code);
    if (bad) problems.push(`${url}: hreflang="${code}": ${bad}`);
    if (codes.has(code.toLowerCase()) && codes.get(code.toLowerCase()) !== href) problems.push(`${url}: ${code} points to two URLs`);
    codes.set(code.toLowerCase(), href);
    if (!/^https?:\/\//i.test(href)) { problems.push(`${url}: ${code} href is not absolute: ${href}`); continue; }
    const target = new URL(href).href;
    const other = await load(target);
    if (other.status !== 200) problems.push(`${url}: ${code} target returns ${other.status}: ${target}`);
    else {
      if (other.noindex) problems.push(`${target}: is noindex but listed as ${code}`);
      if (other.canonical && other.canonical !== target) problems.push(`${target}: canonical points elsewhere: ${other.canonical}`);
      if (!other.alternates.some((a) => URL.canParse(a.href) && new URL(a.href).href === url)) problems.push(`${target}: no return link to ${url}`);
    }
  }
  if (!page.alternates.some((a) => URL.canParse(a.href) && new URL(a.href).href === url)) problems.push(`${url}: does not list itself`);
}
const unique = [...new Set(problems)];
console.log(`${pages.size} pages fetched, ${unique.length} problems`);
for (const p of unique) console.log(`- ${p}`);
process.exitCode = unique.length ? 1 : 0;
