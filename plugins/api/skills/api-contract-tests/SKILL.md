---
name: api-contract-tests
description: Adds tests that fail when an API and the code that calls it stop agreeing, using schema checks, consumer-driven contracts or checks against a provider's sandbox. Use when mocks pass but production breaks, when the frontend and backend are deployed separately, when a renamed or null field crashed a client, when a third-party API changes without notice, or when choosing between Pact, OpenAPI validation and end-to-end tests.
license: MIT
---

# API contract tests

Each side can have a green test suite while the integration is broken, because the client's tests use a mock written from memory. A contract test makes both sides check against the same thing.

## 1. Choose the smallest tool that fits

| Situation | Use |
| --- | --- |
| One repository, same language on both sides | Shared or generated types plus a few end-to-end tests. A contract tool adds little |
| You own the API, clients are many or unknown | OpenAPI document as the contract, checked against real responses |
| A few known clients and services, separate teams and deploys | Consumer-driven contracts (Pact) with a broker |
| Third-party API you do not control | Schema checks on the fields you use, against their sandbox on a schedule |

Do not start with Pact because it is well known. It needs a broker, both teams, and a change to the deploy process. If nobody will look at a red contract, it is wasted work.

## 2. The API side: check real responses

The existing feature tests already call the endpoints. Validate their responses against the schema, so every test also becomes a contract test.

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);

const order = ajv.compile({
  type: 'object',
  required: ['id', 'status', 'total_minor', 'currency', 'shipped_at'],
  properties: {
    id: { type: 'string' },
    status: { type: 'string' },
    total_minor: { type: 'integer' },
    currency: { type: 'string', pattern: '^[A-Z]{3}$' },
    shipped_at: { type: ['string', 'null'], format: 'date-time' },
  },
});

test('GET /orders/{id} matches the contract', async () => {
  const response = await fetch(`${process.env.BASE_URL}/orders/ord_1`, {
    headers: { authorization: `Bearer ${process.env.TEST_TOKEN}` },
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /^application\/json/);
  assert.ok(order(await response.json()), JSON.stringify(order.errors));
});
```

In a real project load the schema from the OpenAPI file instead of copying it. For PHP there are validators that plug into feature tests; check that the one you pick supports your OpenAPI version, because several stop at 3.0.

Rules that make these tests useful:

- **Test the shapes that vary:** an order with no items, a null date, the longest text, a deleted customer. One perfect record proves little. Null handling is where most contracts break.
- **Test the errors too:** 401, 404 and 422 have a contract.
- **Do not fail on extra response fields.** Adding a field is allowed. If the test forbids it, people switch the test off.
- **An optional field that is never present** passes every schema check. Mark fields as required when clients need them.
- For wide coverage, add a tool that generates requests from the document, such as Schemathesis, against a throwaway environment only. It writes and deletes data.

Block structural breaks before review, by comparing the document with the main branch:

```bash
git show origin/main:openapi.yaml > /tmp/openapi-main.yaml
oasdiff breaking /tmp/openapi-main.yaml openapi.yaml --fail-on ERR
```

## 3. The client side: stop using mocks from memory

- Build mocks from the contract: a mock server that reads the OpenAPI file, or saved real responses that are validated against the schema in the same test run. A mock that no longer matches must fail.
- Check data where it enters the client, and fail with a clear message ("orders[3].total_minor is missing") instead of "undefined is not a function" three screens later.
- Test an unknown enum value and an unknown extra field. The client must survive both.

## 4. Pact, if you chose it

1. The client's test describes only the requests it makes and only the fields it reads. It runs against a local mock and produces a contract file.
2. The API's build replays that file against the real code. "Provider states" set up the data ("order 1 exists and is paid").
3. Before each deploy, ask the broker whether this version works with what is live:

```bash
pact-broker can-i-deploy --pacticipant web-shop --version "$GIT_SHA" --to-environment production
pact-broker record-deployment --pacticipant web-shop --version "$GIT_SHA" --environment production
```

- Without the `can-i-deploy` gate, Pact is only a slower mock.
- **Use type matchers, not exact values.** An exact name or date breaks the API's build for no reason, and the API team stops trusting it.
- Do not test business rules here ("discount is 10%"). Those belong to the API's own tests.
- Deploy order still matters. For an additive change the API goes first. To remove a field, all clients go first.

## 5. APIs you do not control

- Write a schema with **only the fields you use**, and validate real responses from their sandbox once a day, in a job separate from the main build. Their outage must not block your deploy.
- Validate in production as well, softly: log a mismatch and continue if the field is not essential.
- Pin their API version if they offer versions, and note its end date in the project.
- Keep a few saved responses, cleaned of personal data, for fast tests. The daily job tells you when they are out of date.
- A sandbox can differ from production. Note the known differences.

## 6. Prove that the tests can fail

A contract test that never fails is decoration. On a branch, make each of these changes and confirm that the build goes red: rename a response field, return `null` in a required field, turn a number into a string, remove an endpoint, and change a status from 404 to 200. Then add a new optional response field and confirm that it stays green.

## Report

State which approach was chosen and why, what is covered out of all endpoints, where the checks run, the result of the break-it test, the mismatches found between code and contract, and who must act when it goes red. Ask before pointing any generated test at a shared or live environment.
