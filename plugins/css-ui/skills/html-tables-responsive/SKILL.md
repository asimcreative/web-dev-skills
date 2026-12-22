---
name: html-tables-responsive
description: Makes data tables readable on phones without losing table semantics, using scroll containers, sticky headers and columns, priority columns or stacked cards, and adds accessible sorting. Use when a table overflows the screen on mobile, a wide report or price list is unreadable, the sticky table header does not stick, stacked mobile cards lose their labels for screen readers, or a sortable column needs to announce its order. For printing tables see css-print-styles.
license: MIT
---

# HTML responsive tables

The quick fix, `display: block` on every table part, makes a phone layout but can strip the table semantics, so screen readers lose the column headers. Choose the pattern by how the table is used, and keep it a real table.

## 1. Start with correct markup

```html
<div class="table-scroll" role="region" aria-labelledby="orders-caption" tabindex="0">
  <table>
    <caption id="orders-caption">Orders this week</caption>
    <thead>
      <tr>
        <th scope="col">Order</th>
        <th scope="col">Customer</th>
        <th scope="col" class="num">Total</th>
        <th scope="col">Status</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <th scope="row">#1042</th>
        <td>Ayesha Khan</td>
        <td class="num">Rs 12,450</td>
        <td>Shipped</td>
      </tr>
    </tbody>
  </table>
</div>
```

- `<caption>` names the table. It can be visually hidden but must exist.
- `scope` on headers. The first cell of each row is often a row header.
- Numbers: right aligned with `font-variant-numeric: tabular-nums`, so digits line up.
- Status in words, not color alone.

## 2. Choose the pattern

| How it is used | Pattern |
| --- | --- |
| Compare across rows (reports, price lists, schedules) | Horizontal scroll with a sticky first column |
| Look up one row and act on it (orders, users) | Fewer columns on phones, details on the row's own page |
| Each row is a record with few fields (cart, invoice lines) | Stacked cards on small screens |
| Very wide data used on desktop | Scroll, plus a choice of visible columns |

Ask the user which columns matter most on a phone. That is a product decision.

## 3. Horizontal scroll done right

```css
.table-scroll { overflow-x: auto; max-inline-size: 100%; }
.table-scroll:focus-visible { outline: 2px solid; outline-offset: 2px; }
table { border-collapse: separate; border-spacing: 0; min-inline-size: 40rem; }
th, td { padding: 0.5rem 0.75rem; text-align: start; }
.num { text-align: end; font-variant-numeric: tabular-nums; }

tbody th[scope="row"], thead th:first-child {
  position: sticky; inset-inline-start: 0; z-index: 1; background: var(--surface, #fff);
}
```

- `tabindex="0"` on the wrapper lets keyboard users scroll it, and `role="region"` with a name tells screen reader users what it is. Without them, a scrollable area is unreachable by keyboard in some browsers.
- Sticky cells need a background, or the scrolled content shows through. `border-collapse: collapse` makes borders of sticky cells disappear while scrolling; use `separate` with zero spacing.
- Show that more columns exist: a fade on the edge, or simply let the last visible column be cut in half.

**Sticky header trap.** The wrapper with `overflow-x: auto` is a scroll container in both directions. A `thead` with `position: sticky; top: 0` sticks to the wrapper, which never scrolls vertically, so it seems not to work. Either give the wrapper a height (`max-block-size: 70dvh; overflow: auto`), which makes it scroll in both directions with the header stuck, or drop the horizontal scroller and keep the page header-only sticky.

## 4. Stacked cards on phones

```css
@media (width < 40rem) {
  .stack thead { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .stack tr { display: grid; grid-template-columns: minmax(7rem, 35%) 1fr; gap: 0.25rem 1rem; padding: 0.75rem 0; border-block-end: 1px solid var(--border, #ccc); }
  .stack td, .stack tbody th { display: contents; }
  .stack td::before, .stack tbody th::before { content: attr(data-label); font-weight: 600; }
}
```

Each cell then needs `data-label="Total"` and its value wrapped, for example `<td data-label="Total"><span>Rs 12,450</span></td>`, so label and value form the two grid columns.

- Changing `display` on table elements has removed table semantics in some browser and screen reader combinations. Because of that, add explicit roles when you use this pattern: `role="table"` on the table, `role="rowgroup"`, `role="row"`, `role="columnheader"`, `role="rowheader"` and `role="cell"`. Then test with a screen reader.
- `display: contents` on cells with backgrounds or borders loses them; style the row instead.
- Labels come from `data-label`, so they must be translated with the rest of the template. Generate them from the same source as the headers.

## 5. Sorting

```html
<th scope="col" aria-sort="ascending">
  <button type="button" class="sort">Total</button>
</th>
```

- A real button inside the header, not a click handler on the `th`.
- `aria-sort` only on the currently sorted column, with `ascending` or `descending`. Remove it from the others.
- Show the direction with an icon that does not depend on color.
- After sorting, keep focus on the button. Announce nothing extra; screen readers read the new state.
- For server-side sorting, put the state in the URL, so back and reload keep it. Paging and filtering belong to laravel-filter-sort-lists or api-pagination-filtering.

## 6. Prove it

1. 320 px wide: no page-level horizontal scroll; the table area scrolls or stacks.
2. Keyboard: Tab reaches the scroll area, arrow keys scroll it, sort buttons work.
3. Screen reader: move through cells in table mode. Each cell must announce its column header. In stacked mode, check the roles kept the table.
4. Long values: a 40-character customer name, a large amount, an empty cell.
5. 200% zoom on desktop.

## Report

Name the pattern chosen per table and why, which columns show on phones (needs the user's agreement), how sorting is announced, and the screen reader and browser combinations tested.
