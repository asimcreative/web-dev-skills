---
name: html-semantic-structure
description: Reviews and fixes the HTML structure of a page, meaning headings, landmarks, lists, buttons versus links and document language, so screen readers, search engines and reader modes understand it. Use when a page is built from divs, headings are chosen by size, there are several h1 elements or skipped levels, clickable divs act as buttons, a skip link is missing, or an audit flags landmarks, heading order or missing lang. For a full audit see ui-accessibility-audit.
license: MIT
---

# HTML semantic structure

Screen reader users move through a page by headings and landmarks the way sighted users scan. When headings are picked for their font size and everything is a `div`, that map is gone. Fix the outline and the elements; leave visual styling to CSS.

## 1. Print the current outline

Run in the console:

```js
(() => {
  const rows = [];
  for (const el of document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading],header,nav,main,aside,footer,section[aria-label],section[aria-labelledby],form[aria-label],search,[role=banner],[role=navigation],[role=main],[role=complementary],[role=contentinfo],[role=search]')) {
    if (el.closest('[hidden],[aria-hidden=true]') || !el.getClientRects().length) continue;
    const level = el.getAttribute('aria-level') || (/^H\d$/.test(el.tagName) ? el.tagName[1] : '');
    const name = el.getAttribute('aria-label') || (el.getAttribute('aria-labelledby') && document.getElementById(el.getAttribute('aria-labelledby'))?.textContent) || '';
    rows.push({ type: level ? `h${level}` : el.tagName.toLowerCase(), text: (level ? el.textContent : name).trim().replace(/\s+/g, ' ').slice(0, 70) });
  }
  console.table(rows);
  console.log('lang:', document.documentElement.lang || 'MISSING', '| h1 count:', rows.filter((r) => r.type === 'h1').length);
})();
```

Read the list alone, without the page. It should make sense as a table of contents.

## 2. Headings

- One `h1` per page that names the page, normally matching the main part of `<title>`. The site logo is not the `h1` on inner pages.
- Do not skip levels going down (`h2` then `h4`). Going back up by several levels is fine.
- Choose the level by structure, then style it with a class. A small `h2` is normal; so is a large `p`.
- Card titles in a grid are headings of the same level, one below the section heading.
- Text that only looks like a heading ("Free shipping!") is not one. Headings that are only images need alt text, or real text.
- Sectioning elements do not change heading levels. No browser or screen reader implements the old "outline algorithm", so an `h1` in every `section` produces a flat list of `h1`s.

## 3. Landmarks

```html
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header>...<nav aria-label="Main">...</nav></header>
  <main id="main" tabindex="-1">...</main>
  <aside aria-label="Related articles">...</aside>
  <footer>...</footer>
</body>
```

- Exactly one visible `main`. The skip link targets it; `tabindex="-1"` makes focus move there in every browser.
- `header` and `footer` count as page banner and content info only when they are not inside `article`, `aside`, `main`, `nav` or `section`.
- When there are several `nav` elements, give each a name: "Main", "Breadcrumb", "Footer". Do not repeat "navigation" in the name; it is announced already.
- `section` is a landmark only when it has a name (`aria-labelledby` pointing at its heading). Without one it is just a `div`, which is fine.
- `<search>` wraps a search form and is widely available since April 2026. Older browsers treat it as a `div`, so add `role="search"` if they matter.

## 4. The right element

| Behavior | Element | Common wrong version |
| --- | --- | --- |
| Goes to another URL | `<a href>` | `<button onclick="location=...">` |
| Does something on this page | `<button type="button">` | `<a href="#">` or `<div onclick>` |
| Submits a form | `<button>` inside the form | A `div` with a submit handler |
| Group of items | `<ul>` or `<ol>` | `div`s with bullets in CSS |
| Name and value pairs | `<dl>` | A table or `div` pairs |
| Data with rows and columns | `<table>` with `<th>` | A grid of `div`s |
| A date or time | `<time datetime="2026-12-22">` | Plain text |
| Show and hide a block | `<details>` and `<summary>` | A custom toggle |

A clickable `div` needs `role`, `tabindex`, Enter and Space handling and a focus style to equal a `<button>`. Use the button.

`list-style: none` removes list semantics in Safari. If the list still matters for navigation, add `role="list"` to the `ul`.

## 5. Page-level details

- `<html lang="en">` with the real language, and `lang` on passages in another language. Screen readers pick the voice by it.
- A unique `<title>` per page: page name first, then site name.
- Decorative images: `alt=""`. Informative: alt text that says what the image tells, not "image of". Linked images: alt text that says where the link goes.
- Icon fonts and inline SVG icons: `aria-hidden="true"` on the icon, and text on the control.
- Do not use `aria-label` on a `div` or `span` without a role. It is ignored by many screen readers.
- ARIA roles override the element. `<ul role="menu">` turns a list of links into an application menu that expects arrow keys. Avoid ARIA when an element exists.

## 6. Check

1. Rerun the outline script and compare.
2. Validate the markup: `npx html-validate "dist/**/*.html"` or the W3C checker for a URL. Duplicate IDs break labels and `aria-describedby`.
3. With a screen reader, open the headings list and the landmarks list (NVDA: Insert+F7; VoiceOver: the rotor). Navigate by heading through the whole page.
4. Turn CSS off, or use reader mode. The page should still read in a sensible order.
5. Make sure the visual design did not change. Semantic fixes should be invisible.

## Report

Show the outline before and after, the elements replaced (with counts), landmarks added and their names, and remaining items that need a design or content decision, such as a missing page title.
