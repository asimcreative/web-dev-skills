---
name: test-load-testing
description: Plans and runs load tests with k6 that answer a real question, such as "can we handle the Eid sale", with targets from real traffic, safe limits, server monitoring and a clear verdict. Use when the user expects a traffic spike, asks how many users the site can take, the site slows down at peak, before moving to a new server, or after a performance fix. Covers permission, test data and reading the results correctly.
license: MIT
---

# Load testing with safe limits and real goals

A load test without a goal produces a number nobody can use. A load test without limits can take down a shared server, trigger a host's abuse system, send thousands of emails or charge real cards. Settle both before writing the script.

## 1. Agree the question and the goal

Turn the worry into numbers from real data:

- **Peak traffic:** requests or orders per minute at the busiest hour last year, from analytics or access logs. Multiply by the expected growth for the event.
- **Mix:** what share browses, searches, adds to cart, checks out, uses the API.
- **Success:** for example, at 3 times last year's peak, 95% of page requests under 800 ms, checkout under 2 s, errors below 1%.

Write the question down: "At 600 product views and 20 checkouts per minute, do we meet the targets?" Then the result is a yes or no, plus the point where it breaks.

## 2. Get permission and set limits

- The owner must approve the target, the time and the duration.
- **Never test a server you do not control** without written permission, and never shared hosting. The host may suspend the account.
- Check the CDN, firewall and bot protection. Either allowlist the test machine or test the origin directly, and say which one you measured.
- Turn off or fake everything that leaves the system: emails, SMS, payment gateways, webhooks, courier bookings, analytics.
- Do not run against production during business hours. Prefer a staging server with the same size and data volume. If it must be production, use a quiet hour and a stop plan.
- Agree on a stop condition: error rate over 5%, or the main site getting slow for real users.

## 3. Prepare data

Use realistic data volumes: a shop with 50 products behaves differently from one with 50,000. Create test accounts, carts and orders that can be found and deleted afterwards, for example by an email domain only used for tests. Spread requests over many products and users, or every request hits the same cached row and the result is too good.

## 4. Write the script

The arrival-rate executors keep sending new requests at the planned rate even when the server slows down, as real visitors do. Fixed virtual users wait for each response, so a slow server receives less load and looks better than it is.

```js
import http from 'k6/http';
import { check } from 'k6';
import { SharedArray } from 'k6/data';

const products = new SharedArray('products', () => JSON.parse(open('./products.json')));
const BASE = __ENV.BASE_URL;

export const options = {
  scenarios: {
    browse: {
      executor: 'ramping-arrival-rate',
      startRate: 2,
      timeUnit: '1s',
      preAllocatedVUs: 50,
      maxVUs: 400,
      stages: [
        { target: 10, duration: '3m' },
        { target: 10, duration: '10m' },
        { target: 30, duration: '5m' },
        { target: 0, duration: '1m' },
      ],
    },
  },
  thresholds: {
    http_req_failed: [{ threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '1m' }],
    'http_req_duration{page:product}': ['p(95)<800'],
  },
};

export default function () {
  const p = products[Math.floor(Math.random() * products.length)];
  const res = http.get(`${BASE}/products/${p.slug}`, { tags: { page: 'product' } });
  check(res, { 'status 200': (r) => r.status === 200 });
}
```

Run it with `k6 run -e BASE_URL=https://staging.example.com script.js`. This uses k6 2.x; v2 removed several old flags and commands, so update scripts and CI copied from older guides. A failed threshold makes k6 exit with a non-zero code, which CI can use.

Notes:

- Tag URLs that contain IDs, or each product becomes its own metric.
- Do not log in on every iteration unless login is what you test. `setup()` runs once for the whole test, so use it for a shared API token; for per-user sessions, log each virtual user in on its first iteration (`exec.vu.iterationInScenario === 0` from `k6/execution`) and let its cookie jar keep the session.
- Respect CSRF in forms: fetch the page, read the token, then post.
- Ramp up gradually. A sudden jump tests cold caches and auto-scaling, which is a different question.

## 5. Watch the server during the test

The k6 numbers say that it slowed down; the server says why. Watch in parallel:

- CPU, memory, load and disk IO on every server (`htop`, `vmstat 1`, the provider's graphs).
- PHP-FPM: active and idle workers, and "reached max_children" in its log.
- Database: connections, slow query log, lock waits.
- Queue length and worker throughput.
- Error logs.

Make sure the load generator itself is not the limit: its CPU must stay below about 80%, and it needs enough network capacity. Run it close to the server, not over a home connection.

## 6. Read the results honestly

- Use percentiles (p95, p99), never the average.
- Look at errors first. Fast errors make response times look great.
- Find the knee: the rate at which response times start to climb steeply. That is the real capacity, not the highest rate reached.
- Name the first resource that saturated. That is what to fix or scale.
- Compare with a baseline run on the same setup. A single run has noise; repeat the important one.

After a fix, run the same script with the same data again. Change one thing at a time.

## 7. Clean up

Delete the test orders, accounts and carts by their marker. Reset caches if the test filled them with junk. Check that no emails or messages left the system.

## Report

Give the question, the targets, the environment and its size, the load profile, a table of rate against p95 and error rate, the knee, the resource that limited it, the changes recommended with expected effect, and the limits of the test (CDN bypassed, data size, third parties faked). Running any load test needs the user's explicit approval of target, time and limits.
