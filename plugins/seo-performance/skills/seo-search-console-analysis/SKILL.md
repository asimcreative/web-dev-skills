---
name: seo-search-console-analysis
description: Pulls Search Console performance data through the API or export and turns it into findings, such as pages with many impressions and few clicks, queries split across two pages, and losers between two periods, while avoiding the traps in how the numbers are counted. Use when asked to analyse Search Console data, export more than 1,000 rows, query the Search Analytics API, find quick wins, or explain why totals do not add up.
license: MIT
---

# Search Console analysis

The web interface shows 1,000 rows, rounds things, and invites comparisons that are not like for like. Most wrong conclusions come from not knowing how the numbers are counted. Learn that first, then pull the full data.

## 1. How the numbers are counted

- **Query rows exclude anonymised queries.** Rare queries are hidden for privacy, so the sum of query rows is lower than the chart total. Do not report that gap as lost traffic.
- **Aggregation by property vs by page.** Without a page dimension, a search showing two of your URLs counts one impression. With the page dimension, each URL counts. Totals differ, both are correct.
- **Page means the canonical URL.** Clicks on a duplicate are reported under the canonical Google chose.
- **Position** is the average of the topmost position your site held in each impression. An average over many queries hides everything; analyse position per query and page.
- **Data limits:** 16 months of history; recent days are provisional; the API returns a limited number of rows per day per search type, so very large sites see only part of the long tail. For full data, use the bulk export to BigQuery, which starts from the day it is turned on and has no backfill.
- **Search types** are separate: the API's `type` takes `web` (default), `image`, `video`, `news`, `discover`, `googleNews` and `webMultimodal`. Discover and Google News have no position.

## 2. Pull the data

Use the Search Analytics API with the read-only scope `webmasters.readonly`. Two ways to get a token:

- **Service account** (best for scheduled jobs): enable the Search Console API in a cloud project, create the service account, and add its email as a restricted user of the property in Search Console settings.
- **Your own login with gcloud:** the gcloud docs say scopes outside Google Cloud need your own OAuth client ID, passed with `--client-id-file`. The Search Console API must be enabled in the project that owns that client.

```bash
gcloud auth application-default login --client-id-file=client_secret.json \
  --scopes=https://www.googleapis.com/auth/webmasters.readonly,https://www.googleapis.com/auth/cloud-platform
export GSC_TOKEN=$(gcloud auth application-default print-access-token)
```

Keep `client_secret.json` and service account keys out of the repository. Then page through results with `startRow`. The site is `sc-domain:example.com` for a domain property or the URL prefix with a trailing slash, exactly as `sites.list` returns it.

```js
const site = encodeURIComponent(process.env.GSC_SITE);
const url = `https://www.googleapis.com/webmasters/v3/sites/${site}/searchAnalytics/query`;
const rows = [];
for (let startRow = 0; ; startRow += 25000) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GSC_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      startDate: '2026-09-01', endDate: '2026-11-30',
      dimensions: ['query', 'page'], type: 'web',
      rowLimit: 25000, startRow, dataState: 'final',
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  const batch = (await res.json()).rows ?? [];
  rows.push(...batch);
  if (batch.length < 25000) break;
}
console.log(JSON.stringify(rows));
```

Useful request options (checked against the API reference in December 2026; read it again before relying on newer fields):

- `dimensionFilterGroups` with operators `equals`, `notEquals`, `contains`, `notContains`, `includingRegex` and `excludingRegex` (RE2 syntax).
- `dimensions` including `date`, `country`, `device` and `searchAppearance`. `dataState: "all"` adds fresh, not yet final data; `hour` as a dimension needs `dataState: "hourly_all"`.
- `scope: "generativeAi"` returns clicks, impressions and CTR from Google's generative AI features instead of all results. It works only with `type` `web`, `webMultimodal` or `discover`, has no position, and has data only from 18 May 2026.
- A filter on the `brandedClassification` dimension with `equals` and `BRANDED` or `NON_BRANDED` splits brand searches from the rest. It cannot be combined with a `query` filter, has data only from 21 February 2026, and exists only for properties with enough volume.

Respect the quotas in the reference; requests that group or filter by both query and page cost the most.

## 3. Analyses that pay off

**Click-through rate below the norm for its position.** For each page and query with real impressions, compare its click-through rate with the median of the site's own pages at the same rounded position. Large gaps point to poor titles, a missing rich result, or a results page with features above you (see seo-meta-titles). Use your site's own curve; there is no universal one.

**Striking distance.** Queries with many impressions where the page sits around positions 5 to 15. Improving the page that ranks is usually cheaper than creating a new one.

**Queries split across pages.** Same query, two or more of your pages with impressions over the period, neither clearly ahead. Check whether they serve the same intent (see seo-content-refresh).

**Winners and losers.** Compare two equal periods, aligned by weekday, with the same period a year earlier to remove seasonality. Rank pages by click change, not by percentage, so tiny pages do not top the list.

**Device and country splits.** A page that performs on desktop but not on mobile is often a rendering or layout problem.

## 4. Traps when presenting

- Do not add up query rows and call it total traffic.
- Do not compare a period including today with a complete one.
- State the search type and whether data is by page or by property.
- Small numbers jump: ignore changes on rows with only a handful of clicks.
- Position going up while clicks go down is common when new results features appear.

## Report

Give the date ranges, property and search type used, the method for each finding, and tables of the top opportunities with the URL, query, impressions, clicks, position and the suggested action. Keep the raw export so the numbers can be checked. Read-only access is enough; ask before requesting owner access or turning on the BigQuery export, which needs a billed cloud project.
