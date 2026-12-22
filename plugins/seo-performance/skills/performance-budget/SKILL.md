---
name: performance-budget
description: Sets numeric limits for page speed and weight per template, then enforces them in CI with Lighthouse CI assertions and in production with field monitoring, so a site that was made fast stays fast. Use when asked for a performance budget, to fail a build when pages get slower, add Lighthouse to GitHub Actions or another pipeline, stop bundle growth, or alert when Core Web Vitals regress.
license: MIT
---

# Performance budget

Budgets fail in two ways: numbers copied from a blog that the site already breaks, so the check is switched off within a week, or a single Lighthouse score threshold that flips between pass and fail from run to run. Start from today's numbers, budget the things that cause regressions, and make the lab check stable.

## 1. Start from measured values

- **Field:** 75th percentile LCP, INP and CLS per page group from CrUX or your own monitoring. These are the goals: LCP 2.5 s, INP 200 ms, CLS 0.1.
- **Lab:** run Lighthouse five times per key template on the CI machine and note the median LCP, Total Blocking Time and CLS, plus bytes and request counts by type.
- **Weight:** JavaScript bytes, CSS bytes, image bytes, font count, third-party count per template.

Set each budget at the current value or slightly below for things that are fine, and at a reachable target for the problem. Tighten after each improvement. A budget that fails on day one gets ignored.

## 2. Choose what to budget

| Budget | Why | Where checked |
| --- | --- | --- |
| Script bytes per page | Main cause of slow interactions and gradual slowdown | CI, bundle analyser |
| LCP and TBT in lab | Catches render-blocking and heavy main-thread changes | CI |
| CLS in lab | Catches missing dimensions and inserted content | CI |
| Third-party request count | Catches tags added outside the code review | CI and weekly crawl |
| Field LCP, INP, CLS at p75 | The real goal; lab cannot replace it | Monitoring alerts |

Avoid budgeting the overall Lighthouse performance score; it mixes metrics and moves with Lighthouse versions.

## 3. Lighthouse CI configuration

This `lighthouserc.json` builds a static site directory, runs three times per URL and asserts on metrics and resources:

```json
{
  "ci": {
    "collect": {
      "staticDistDir": "./dist",
      "url": ["http://localhost/index.html", "http://localhost/products/sample/index.html"],
      "numberOfRuns": 3
    },
    "assert": {
      "assertions": {
        "largest-contentful-paint": ["error", { "maxNumericValue": 2500, "aggregationMethod": "median-run" }],
        "total-blocking-time": ["error", { "maxNumericValue": 200, "aggregationMethod": "median-run" }],
        "cumulative-layout-shift": ["error", { "maxNumericValue": 0.1, "aggregationMethod": "pessimistic" }],
        "resource-summary:script:size": ["error", { "maxNumericValue": 170000 }],
        "resource-summary:third-party:count": ["warn", { "maxNumericValue": 10 }]
      }
    },
    "upload": { "target": "filesystem", "outputDir": "./lhci-report" }
  }
}
```

Notes:

- `resource-summary` sizes are in bytes in assertions. The older `budget.json` format uses kilobytes, and cannot be combined with `assertions` in the same config; use one approach.
- For a server-rendered app, replace `staticDistDir` with `startServerCommand` and real URLs, or point at a preview deployment.
- `median-run` uses the run with the median performance score, which smooths noise. `pessimistic` fails if any run exceeds the limit; keep it for metrics that should never spike.
- Lighthouse 13 replaced many older audits with insights. Assert on metric and `resource-summary` IDs, which are stable, and check any other audit ID against the installed version.
- Pin versions so updates do not move numbers silently.

Run it in CI:

```yaml
- name: Lighthouse CI
  run: |
    npm run build
    npx --yes @lhci/cli@0.18.0 autorun
```

`autorun` exits non-zero when an `error` assertion fails, which fails the job. Upload the report folder as a build artifact so people can see why.

## 4. Make lab results stable

- Run on the same machine type every time; shared CI runners vary. Compare against the same branch baseline, not absolute numbers, if noise stays high.
- Use at least three runs; five for decisions.
- Exclude ads and A/B tests in CI, or the numbers depend on the campaign that day.
- Test logged-out pages with real content, not an empty development database.

## 5. Field monitoring

Collect web-vitals from real users per page group and alert when a 7-day p75 crosses the budget for two days in a row. Watch CrUX monthly for trends, and annotate deploys so a jump can be traced. Lab budgets catch regressions before release; field alerts catch what the lab cannot see, such as slow interactions and third-party tags.

## 6. Agree how to handle failures

Write down: who may raise a budget, that raising needs a reason in the pull request, and that a failing budget blocks merge except with that approval. Review budgets every quarter.

## Report

Deliver the budget table per template with current values and limits, the CI config and where it runs, the field alert settings, and the failure policy. Blocking merges and adding CI minutes affect the whole team; agree the policy with the owner before turning `error` assertions on, and start with `warn` if they prefer.
