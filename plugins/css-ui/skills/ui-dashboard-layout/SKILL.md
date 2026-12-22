---
name: ui-dashboard-layout
description: Designs and builds admin dashboards and back-office screens that people can scan and act on, with a clear page frame, KPI cards, tables, filters and charts that hold up with real data. Use when building an admin panel or dashboard, a dashboard is cluttered with equal-weight widgets, numbers are hard to compare, the sidebar wastes space or breaks on tablets, or charts and tables overflow. For Filament admin panels see laravel-filament-resource.
license: MIT
---

# UI dashboard layout

Dashboards fail when every widget gets the same size and weight. Users come with two or three questions ("Are orders coming in? What needs my action?"). Find those questions, answer them at the top, and put everything else one click away.

## 1. Ask first

- Who uses it, how often, on what screen, and what they do next after looking. A store owner on a phone in the morning differs from a support agent at a desk all day.
- The three questions the main screen must answer, and the actions it must offer.
- The real data ranges: number of orders per day, longest product name, currency, largest amounts. Design with these, not with "1,234".
- Permissions: what different roles may see. Hidden data must also be blocked by the server, not just the layout.

## 2. The frame

```css
.app {
  display: grid;
  min-block-size: 100dvh;
  grid-template: "top" auto "main" 1fr / minmax(0, 1fr);
}
@media (width >= 64rem) {
  .app { grid-template: "side top" auto "side main" 1fr / 15rem minmax(0, 1fr); }
  .app > .sidebar { position: sticky; inset-block-start: 0; block-size: 100dvh; overflow-y: auto; }
}
.app > .main { padding: clamp(1rem, 2vw, 2rem); }
```

- Sidebar navigation on desktop, a drawer below 64rem; see ui-navigation-menu.
- The main area fills the width. Cap only text blocks and forms, not the tables and charts that benefit from space.
- One page title, a short description if needed, and the page's primary action at the top right (top left in RTL).
- `minmax(0, 1fr)` on the main column stops wide tables from pushing the page sideways.

## 3. Top of the page: the answers

KPI cards:

- Four or fewer. Each shows the value, the period, and a comparison that says which direction is good: "Rs 482,300, up 12% vs last 7 days".
- Use tabular numbers and real formatting: currency, thousands separators, sensible rounding (`Intl.NumberFormat`). Show the exact value in a tooltip or on the detail page.
- Color for direction only together with text or an arrow. "Up" is not always good (refunds, costs).
- A card is a link when there is a detail view. Make the whole card the link, with the heading as its name.
- Show the time the data was last updated, and the timezone.

Below that, "needs action" lists: orders to ship, failed payments, low stock. Each row has the action, not only a link.

## 4. Layout of the rest

- A grid with `repeat(auto-fill, minmax(min(100%, 20rem), 1fr))` for cards, but give important charts and tables a full row. Mixed sizes signal importance.
- Group by question, with headings, not by widget type.
- Avoid user-arranged drag-and-drop widgets unless users really ask for it. It needs a keyboard alternative and costs a lot to build and test.
- Filters: one bar above the content they affect, with the active filters visible as removable chips, and the state in the URL so it can be shared and survives reload.

## 5. Tables in dashboards

Tables are the main tool of a back office. Right-align numbers, left-align text, keep row actions in a fixed last column, and limit visible columns to what the decision needs. Support sort on the columns people actually sort, pagination or virtual scrolling for big sets, and bulk actions with a clear count of selected rows. On small screens follow html-tables-responsive.

## 6. Charts

- A chart must answer a question a number cannot. Trend over time: line. Comparison of categories: horizontal bars, sorted. Part of a whole with two or three parts: a bar or simple numbers. Avoid pies with many slices and 3D anything.
- Label axes and units, start bar axes at zero, and use the same time range as the KPI cards.
- Colors: a small accessible palette, never color alone; also provide the numbers in a table or on hover and focus.
- Reserve chart height before data loads, so the page does not jump.
- Charts drawn on `canvas` are invisible to screen readers. Provide a text summary or a data table.

## 7. Density and states

- Offer comfortable spacing by default; a compact mode helps heavy users with many rows.
- Every widget has its own loading, empty and error state; see ui-empty-loading-error-states. One failing chart must not blank the page.
- Long values: product names truncate with the full text available on hover and focus, numbers never truncate.

## 8. Prove it

Test with production-like data volumes and extremes (zero orders today, a record day, a 60-character product name, a negative balance), at 1280, 1440 and 1920 px and on a tablet, in dark mode if offered, with keyboard only. Measure how long the page takes to show the top answers on a normal connection; slow aggregate queries belong in a cache or a background job.

## Report

State the questions the dashboard answers, the layout per breakpoint, the KPI definitions with their exact calculation and period, what moved off the main screen, and test results. KPI definitions must be confirmed by the user; a wrong number on a dashboard is worse than none.
