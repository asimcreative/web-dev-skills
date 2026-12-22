---
name: api-openapi-spec
description: Writes, repairs and checks an OpenAPI document so that it matches the running API and works in client generators. Use when asked for a Swagger file, openapi.yaml or API spec, when moving from OpenAPI 3.0 to 3.1 or 3.2, when a linter or code generator rejects the file, when generated types are wrong or everything is optional, or when the docs no longer match real responses.
license: MIT
---

# OpenAPI document

A spec that validates can still be wrong. The usual failures are fields marked optional that are always present, missing error responses, and a file nobody has compared with the running server.

## 1. Settle three things

1. **Which side is the truth?** If the API exists, the code and real responses are the truth, and the spec describes them. Report bugs you find; do not document the behaviour you wish it had. If the API does not exist yet, the spec comes first.
2. **Generated or hand-written?** If the project already generates the file from annotations or route code, change the source, never the output.
3. **Which version?** Use what the tools in the project support. 3.1 is the safe default for new files. 3.2 adds features such as a `query` operation, but check each generator, linter and docs viewer before choosing it.

## 2. Traps between 3.0 and 3.1

3.1 schemas are real JSON Schema 2020-12. Many tools ignore the old keywords without an error, so the file passes and the types are wrong.

| 3.0 | 3.1 and later |
| --- | --- |
| `type: string` with `nullable: true` | `type: [string, 'null']` |
| `$ref` that may be null | `anyOf` with the `$ref` and `type: 'null'` |
| `minimum: 0` with `exclusiveMinimum: true` | `exclusiveMinimum: 0` |
| `example:` inside a schema | `examples:` as a list |
| `format: binary` for a raw upload | leave the schema out, or use `contentMediaType` |

## 3. Write it from evidence

Collect routes, validation rules, response classes and tests. Then call each endpoint and save the real response. Fill in the parts people skip:

- **`required`.** Everything is optional unless listed. In responses, list every field that is always present, even when it can be null. "Required" and "nullable" are separate facts.
- **`operationId`.** Stable, unique and readable (`listOrders`). Generators turn it into method names, so renaming one breaks client code.
- **Errors.** Document 401, 403, 404, 409, 422 and 429 where they can happen, with one shared error schema through `components/responses`.
- **Security.** Set it globally, and mark public endpoints with `security: []`. Without a global rule, a forgotten endpoint is documented as public.
- **Read and write shapes.** Use separate schemas (`OrderCreate`, `Order`) when they differ in more than an ID. Generators treat `readOnly` differently.
- **`additionalProperties: false`.** Use it on request bodies to catch typos. Avoid it on responses, or adding a field breaks strict clients. Inside `allOf` it rejects the sibling's fields; use `unevaluatedProperties: false` on the outer schema instead.
- **Limits.** `maxLength`, `maxItems`, `minimum`, `pattern`. Copy them from the validation code.
- **Examples** with realistic values, taken from a test account and never from production customers.

A shape that lints cleanly and generates good types:

```yaml
openapi: 3.1.1
info:
  title: Orders API
  version: 1.4.0
  license: { name: Proprietary, url: https://example.com/terms }
servers:
  - url: https://api.shop.test/v1
security:
  - bearer: []
paths:
  /orders/{orderId}:
    get:
      operationId: getOrder
      summary: Get one order
      parameters:
        - name: orderId
          in: path
          required: true
          schema: { type: string }
      responses:
        '200':
          description: The order
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Order' }
        '404': { $ref: '#/components/responses/Problem' }
components:
  securitySchemes:
    bearer: { type: http, scheme: bearer }
  responses:
    Problem:
      description: The request failed
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problem' }
  schemas:
    Order:
      type: object
      required: [id, status, total_minor, currency, shipped_at]
      properties:
        id: { type: string, examples: [ord_81] }
        status: { type: string, description: New values may be added., examples: [paid] }
        total_minor: { type: integer, description: Amount in the smallest currency unit. }
        currency: { type: string, pattern: '^[A-Z]{3}$' }
        shipped_at: { type: [string, 'null'], format: date-time }
    Problem:
      type: object
      properties:
        type: { type: string, format: uri-reference }
        title: { type: string }
        status: { type: integer }
        detail: { type: string }
```

Response codes are quoted strings in YAML. Quote `'null'`, `'no'` and version-like numbers as well, or YAML changes their type.

## 4. Check it in three layers

```bash
npx @redocly/cli lint openapi.yaml
npx @redocly/cli bundle openapi.yaml -o dist/openapi.yaml
schemathesis run dist/openapi.yaml --url http://localhost:8000/api/v1 -H "Authorization: Bearer $TOKEN"
```

1. **Structure:** the linter. Fix errors, and read the warnings instead of switching rules off.
2. **Truth:** Schemathesis sends generated requests and compares the answers with the spec. It creates, changes and deletes data, so run it only against a local or throwaway environment.
3. **Usefulness:** generate a client for one language the user really uses, and read the types for two endpoints. `any`, `unknown` or optional on everything means the spec is still weak.

Then add the linter and a breaking-change check to CI. `oasdiff breaking old.yaml new.yaml --fail-on ERR` exits non-zero when a change can break clients.

## Report

State the version chosen and why, how many operations are documented out of how many routes exist, the lint and conformance results, every place where the server and the spec disagreed and which side you changed, and any endpoint you could not call. Ask before publishing the file: it can reveal internal endpoints.
