#!/usr/bin/env node
// Builds the static website into _site. Usage: npm ci && node scripts/site.mjs
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { Marked } from 'marked';
import { loadCatalog, readSkill, root } from './lib.mjs';

const BASE = 'https://asimcreative.github.io/web-dev-skills/';
const REPO = 'https://github.com/asimcreative/web-dev-skills';
const out = join(root, '_site');
rmSync(out, { recursive: true, force: true });
const put = (path, text) => { mkdirSync(dirname(join(out, path)), { recursive: true }); writeFileSync(join(out, path), text); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const ld = (data) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...data }).replaceAll('<', '\\u003c')}</script>`;
const cut = (s, max) => (s.length <= max ? s : `${s.slice(0, s.lastIndexOf(' ', max - 3)).replace(/[,;:.]$/, '')}...`);
const author = { '@type': 'Person', name: 'Muhammad Asim Saleem', url: 'https://www.asimsaleem.dev', sameAs: ['https://github.com/asimcreative', 'https://www.linkedin.com/in/asimcreative'] };

const categories = loadCatalog().map((c) => ({ ...c, skills: c.skills.flatMap((s) => {
  const dir = join(root, 'plugins', c.id, 'skills', s.name);
  if (!existsSync(join(dir, 'SKILL.md'))) return [];
  const { meta, body } = readSkill(join(dir, 'SKILL.md'));
  return [{ ...s, dir, category: c, description: meta.description, title: body.match(/^# (.+)$/m)[1], body: body.replace(/^# .+$/m, '') }];
}) })).filter((c) => c.skills.length);
const skills = categories.flatMap((c) => c.skills);
const faq = JSON.parse(readFileSync(join(root, 'site/faq.json'), 'utf8'));

const page = ({ path, title, description, head = '', body }) => {
  const up = '../'.repeat(path.split('/').length - 1) || './';
  const url = BASE + path.replace(/index\.html$/, '');
  put(path, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="author" content="Muhammad Asim Saleem">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Web Dev Skills">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${BASE}social.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${up}favicon.svg" type="image/svg+xml">
<script>try{var t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t}catch(e){}</script>
<link rel="stylesheet" href="${up}style.css">
${head}
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
<header class="top"><a class="brand" href="${up}">web-dev-skills</a><a href="${REPO}">GitHub</a><button id="theme" type="button">Light / dark</button></header>
${body}
<footer>Free and open source (MIT). Made by <a href="https://www.asimsaleem.dev">Muhammad Asim Saleem</a>. Found a mistake? <a href="${REPO}/issues">Open an issue</a>.</footer>
<script type="module" src="${up}app.js"></script>
</body>
</html>
`);
};
const cmd = (label, code) => `<div><span>${label}</span><div class="cmd"><code>${esc(code)}</code><button type="button">Copy</button></div></div>`;

for (const s of skills) {
  const source = `plugins/${s.category.id}/skills/${s.name}`;
  const marked = new Marked({ gfm: true, walkTokens(token) {
    if (token.type === 'link' && !/^(https?:|mailto:|#)/.test(token.href)) token.href = `${REPO}/blob/main/${posix.normalize(`${source}/${token.href}`)}`;
  } });
  const html = marked.parse(s.body).replaceAll('<table>', '<div class="table"><table>').replaceAll('</table>', '</table></div>');
  const siblings = s.category.skills;
  const at = siblings.indexOf(s);
  const near = [...siblings.slice(at + 1), ...siblings.slice(0, at)].slice(0, 8);
  const url = `${BASE}skills/${s.name}/`;
  put(`skills/${s.name}/SKILL.md`, readFileSync(join(s.dir, 'SKILL.md'), 'utf8'));
  page({
    path: `skills/${s.name}/index.html`,
    title: `${cut(s.title, 42)}: ${s.category.title.length < 14 ? `${s.category.title} ` : ''}agent skill`,
    description: cut(s.description, 158),
    head: `<link rel="alternate" type="text/markdown" href="SKILL.md">
${ld({ '@type': 'TechArticle', headline: s.title, description: s.description, url, inLanguage: 'en', isAccessibleForFree: true, license: 'https://opensource.org/licenses/MIT', author, isPartOf: { '@type': 'WebSite', name: 'Web Dev Skills', url: BASE } })}
${ld({ '@type': 'BreadcrumbList', itemListElement: [['Web Dev Skills', BASE], [s.category.title, `${BASE}${s.category.id}/`], [s.title, url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) })}`,
    body: `<div class="article"><nav class="crumbs" aria-label="Breadcrumb"><a href="../../">All skills</a> / <a href="../../${s.category.id}/">${esc(s.category.title)}</a></nav>
<main id="content"><h1>${esc(s.title)}</h1><p class="lead">${esc(s.description)}</p>
${html}</main>
<aside><div class="install">${cmd('Install this skill', `npx skills add asimcreative/web-dev-skills --skill ${s.name}`)}</div>
<p><button type="button" class="copy-md" data-src="SKILL.md">Copy SKILL.md</button></p>
<h2>Source</h2><ul><li><a href="${REPO}/tree/main/${source}">View on GitHub</a></li><li><a href="SKILL.md">Plain Markdown</a></li></ul>
${near.length ? `<h2>More ${esc(s.category.title)} skills</h2><ul>${near.map((n) => `<li><a href="../${n.name}/">${n.name}</a></li>`).join('')}</ul>` : ''}</aside></div>`,
  });
}

const rows = (list, up) => `<ul class="rows">${list.map((s) => `<li data-more="${esc(s.description)}"><a href="${up}skills/${s.name}/">${s.name}</a><span>${esc(cap(s.scope))}</span></li>`).join('\n')}</ul>`;
for (const c of categories) {
  page({
    path: `${c.id}/index.html`,
    title: `${c.skills.length} ${c.title} skills for AI coding agents`,
    description: cut(`${c.summary}. ${c.skills.length} free agent skills with install commands and full source.`, 158),
    head: ld({ '@type': 'CollectionPage', name: `${c.title} skills`, url: `${BASE}${c.id}/`, author, mainEntity: { '@type': 'ItemList', numberOfItems: c.skills.length, itemListElement: c.skills.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.name, url: `${BASE}skills/${s.name}/` })) } }),
    body: `<main id="content"><section class="hero"><div><h1>${esc(c.title)} skills for coding agents</h1><p>${esc(c.summary)}. Pick one of the ${c.skills.length} skills below, or install the whole category.</p></div>
<div class="install">${cmd('Add the marketplace in Claude Code', '/plugin marketplace add asimcreative/web-dev-skills')}${cmd('Install this category', `/plugin install ${c.id}@web-dev-skills`)}</div></section>
<section class="group" style="padding:0 var(--gutter) 3rem">${rows(c.skills, '../')}<p><a href="../">All ${skills.length} skills</a></p></section></main>`,
  });
}
page({
  path: 'index.html',
  title: `${skills.length} agent skills for web developers: Laravel, WordPress, Shopify`,
  description: `${skills.length} free agent skills for Claude Code, Codex and Cursor: Laravel, PHP, MySQL, WordPress, WooCommerce, Shopify, React, security, servers and SEO.`,
  head: `${ld({ '@type': 'SoftwareSourceCode', name: 'Web Dev Skills', description: `${skills.length} open-source agent skills for web developers`, url: BASE, codeRepository: REPO, license: 'https://opensource.org/licenses/MIT', author })}
${ld({ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })}`,
  body: `<main id="content"><section class="hero"><div><h1>${skills.length} agent skills for everyday web work</h1><p>Give your coding agent a careful, step-by-step way of working on Laravel, PHP, WordPress, Shopify, databases, servers, security and SEO. Free, open source, and readable before you install.</p></div>
<div class="install">${cmd('Choose skills for any supported agent', 'npx skills add asimcreative/web-dev-skills')}${cmd('Or add the marketplace in Claude Code', '/plugin marketplace add asimcreative/web-dev-skills')}</div></section>
<div class="browse"><nav class="cats" aria-label="Categories">${categories.map((c) => `<a href="${c.id}/">${esc(c.title)}<span>${c.skills.length}</span></a>`).join('')}</nav>
<div><div class="find"><label for="q">Find a skill</label><input id="q" type="search" placeholder="checkout, slow query, 502, Urdu" autocomplete="off"><output id="count" for="q">${skills.length} skills</output></div>
${categories.map((c) => `<section class="group" id="${c.id}" data-title="${esc(c.title)}"><h2>${esc(c.title)}</h2><p>${esc(c.summary)}.</p>${rows(c.skills, '')}</section>`).join('\n')}</div></div>
<section class="faq"><h2>Questions</h2>${faq.map(([q, a]) => `<div><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join('')}</section></main>`,
});

const urls = ['', ...categories.map((c) => `${c.id}/`), ...skills.map((s) => `skills/${s.name}/`)];
put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${BASE}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
put('llms.txt', `# Web Dev Skills

> ${skills.length} free, open-source agent skills for web developers, in ${categories.length} categories, by Muhammad Asim Saleem. Each skill is a SKILL.md file. Install with: npx skills add asimcreative/web-dev-skills

${categories.map((c) => `## ${c.title}\n\n${c.skills.map((s) => `- [${s.name}](${BASE}skills/${s.name}/SKILL.md): ${cap(s.scope)}`).join('\n')}`).join('\n\n')}
`);
put('.nojekyll', '');
for (const f of readdirSync(join(root, 'site'))) if (f !== 'faq.json') cpSync(join(root, 'site', f), join(out, f));
console.log(`${urls.length} pages in _site`);
