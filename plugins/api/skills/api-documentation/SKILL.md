---
name: api-documentation
description: Writes or repairs API documentation so a developer who has never seen the API makes a successful call in minutes. Covers the quickstart, authentication, errors, limits, webhooks, changelog and examples that are tested. Use when asked to document an API, when partners keep asking the same questions, when examples do not run when copied, when only a generated endpoint list exists, or before giving an API to an outside team.
license: MIT
---

# API documentation

A generated list of endpoints is a reference, not documentation. New developers fail earlier: where to get a key, which base URL, and what the first working request looks like.

## 1. Collect before writing

- Who reads this, and what is the first thing they want to do? One or two tasks, not twenty.
- The last support questions about the API. They are the table of contents.
- The real behaviour: call every endpoint you describe. Code, old docs and memory disagree more often than people think.
- What must stay private: internal endpoints, admin fields, staging addresses, customer data in examples.

List anything you cannot verify as a question for the user. Never fill a gap with a guess. A wrong sentence in the docs costs more than a missing one.

## 2. The quickstart

One page, in this order:

1. What the API does, in one sentence, and what it does not do.
2. How to get a **test** key, and how long that takes if a person must approve it.
3. The base URLs for test and live.
4. One harmless request that can be copied, with its full response:

```bash
export API_KEY=your_test_key
curl -sS https://sandbox.example.com/v1/customers?limit=1 \
  -H "Authorization: Bearer $API_KEY"
```

5. One real task from start to end, such as creating an order and reading its status.
6. The two errors a beginner will meet first, and how to fix them.

Test it like a stranger: open a new terminal with nothing set up, follow only the page, and note each moment where you needed to know something else. Better still, ask someone outside the project to do it and do not help.

## 3. The pages people look for later

| Page | Must answer |
| --- | --- |
| Authentication | How to send it, scopes, expiry, how to replace a key without downtime |
| Errors | The format, the list of error types, and for each one **what the caller should do** |
| Limits | Numbers, what is counted, response headers, what to do on 429 |
| Pagination, filters | One loop that reads all pages, in code |
| Retries | Which calls are safe to repeat, how idempotency keys work, how long they are kept |
| Webhooks | Event list, example payloads, signature check with the raw body, retry schedule, duplicates and order |
| Testing | Test cards or numbers, how to cause each failure, how the sandbox differs from live |
| Conventions | Time zone, money units, ID types, null or missing, new enum values |
| Changelog | Date, change, who is affected, what to do. Breaking changes marked clearly |
| Support | Where to ask and what to send (request ID, time) |

Leave out pages that do not apply. An empty "coming soon" page makes readers doubt the rest.

## 4. The reference

Generate it from the OpenAPI document, and improve the document rather than the output. For each endpoint a reader needs:

- what it does and **when to use it instead of the similar one**
- the permission needed
- every parameter with type, default, limits and an example. "The customer's name" for `customer_name` says nothing; "Printed on the invoice, max 100 characters" does
- side effects: does it send an email, charge a card, start a job?
- a complete example response, not a shortened one
- the errors specific to this endpoint

## 5. Examples that stay true

- **Run them in the build.** Keep the examples as real files, run them against a test environment, and insert them into the pages. Examples pasted by hand go out of date with the next release.
- The same story everywhere: the ID returned in step 2 is the ID used in step 3.
- Offer curl plus the one or two languages your users really use. Six untested languages are worse than one that works.
- Realistic but invented data. Reserved domains (`example.com`), test card numbers, and no real phone numbers or names.
- Show error handling and a timeout in code samples. People copy the sample straight into production.
- Never put a working key in an example, not even a test key. Read it from an environment variable.

A cheap first check is to run every self-contained shell example:

```python
import pathlib, re, subprocess, sys

failed = 0
for page in sorted(pathlib.Path("docs").rglob("*.md")):
    for number, code in enumerate(re.findall(r"^```bash\n(.*?)^```", page.read_text(encoding="utf-8"), re.S | re.M), 1):
        if "# not-run" in code:
            continue
        done = subprocess.run(["bash", "-euo", "pipefail", "-c", code], capture_output=True, text=True, timeout=60)
        if done.returncode:
            failed += 1
            print(f"{page} example {number} failed: {done.stderr.strip()[:200]}")
sys.exit(1 if failed else 0)
```

Use `curl --fail-with-body` in tested examples. Plain `curl` exits with 0 on a 404. Run this only on pages you trust, with a test key.

## 6. Write for people in a hurry

- Put the answer first and the background later. Short sentences, second person.
- One word per thing. If the API says `customer`, do not write "client" and "user" for the same object.
- Headings that match what people search for: "Handle a failed payment", not "Advanced topics".
- Say it plainly when something is awkward: "Deleting a customer also cancels their subscriptions. This cannot be undone."
- Stable links. Other people link to these pages, so redirect when a page moves.
- Offer the OpenAPI file as a download, and the pages as plain text or Markdown. Tools read docs too.

## 7. Keep it alive

- A pull request that changes the API must change the document and the changelog. Put that in the template, and compare the list of routes with the list of documented endpoints in the build.
- Give the docs an owner.
- Add a "was this wrong?" link that creates an issue with the page address.

## Report

Give the list of pages, the result of the clean-terminal test with the time it took, the examples that were run and those that were not, the differences found between old docs and real behaviour, and the open questions. Get the user's approval before publishing, and let them confirm every statement about prices, limits, support hours and guarantees.
