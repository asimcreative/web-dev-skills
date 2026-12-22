---
name: mysql-schema-design
description: Turns written requirements into MySQL tables with the right keys, types, constraints and delete rules, and reviews an existing CREATE TABLE before it reaches production. Use when designing a database for a new feature, choosing between INT, BIGINT and UUID keys, DECIMAL or FLOAT for money, ENUM or a lookup table, DATETIME or TIMESTAMP, or when bad data keeps getting in. For indexes that serve specific slow queries use mysql-index-design.
license: MIT
---

# MySQL schema design

Tables are cheap to change on day one and expensive after a million rows. The usual regrets are rules that live only in application code, history that changes when a product is edited, and types picked by habit.

## 1. Turn requirements into facts

Get answers before writing a table. Each one changes the design:

- What must be unique, and within what scope? "Email is unique" is a different key from "email is unique per tenant".
- Which values must never change after the event? An invoice needs the price, tax rate, product name and address **as they were**. Copy them into the invoice row. That is history, not duplication.
- For every relationship: what happens to the child when the parent is deleted?
- Which lists will be read, filtered by what, sorted by what?
- How many rows after three years, and how long must each table be kept?
- Which columns are personal data, and who may read them?

Write the assumptions down and show them to the user. A wrong assumption is easier to correct in a sentence than in a migration.

## 2. Choose types

| Data | Use | Why not the usual alternative |
| --- | --- | --- |
| Primary key | `BIGINT UNSIGNED AUTO_INCREMENT` | Signed `INT` stops at 2,147,483,647, and the change later copies the table and every child |
| Public identifier | Extra `BINARY(16)` or `CHAR(26)` column, unique | A random UUID as primary key scatters inserts and is copied into every secondary index |
| Money | `DECIMAL(12,2)` plus a `CHAR(3)` currency, or integer minor units | `FLOAT` and `DOUBLE` cannot hold 0.10 exactly |
| Rate or percentage | `DECIMAL(7,4)` | Rounding a rate to two places moves totals |
| Moment in time | `DATETIME`, or `DATETIME(6)` for microseconds, always written in UTC | `TIMESTAMP` ends in January 2038 and converts with the session time zone |
| Calendar date | `DATE` | A birthday stored as a moment shifts a day across time zones |
| Future local appointment | Local `DATETIME` plus the zone name, such as `Asia/Karachi` | A stored UTC value is wrong if the zone's rules change |
| Phone, postcode, tax number | `VARCHAR` | Numbers lose the leading zero |
| Status | `VARCHAR(20)` with a `CHECK`, or a lookup table | `ENUM` sorts by position, and removing or reordering a value copies the table |
| Yes or no | `BOOLEAN`, which is `TINYINT(1)` | Often a nullable `cancelled_at` says more: whether and when |

If UUID primary keys are required, store `BINARY(16)` and use a time-ordered value (UUIDv7 made by the application, or `UUID_TO_BIN(UUID(), 1)`), so new rows go to the end of the index.

## 3. Put the rules in the table

```sql
CREATE TABLE shop_orders (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id     BIGINT UNSIGNED NOT NULL,
  order_no      VARCHAR(20)     NOT NULL,
  status        VARCHAR(20)     NOT NULL DEFAULT 'pending',
  currency      CHAR(3)         NOT NULL,
  total         DECIMAL(12,2)   NOT NULL,
  placed_at     DATETIME        NOT NULL,
  cancelled_at  DATETIME        NULL,
  PRIMARY KEY (id),
  UNIQUE KEY shop_orders_tenant_no_unique (tenant_id, order_no),
  KEY shop_orders_tenant_placed_index (tenant_id, placed_at),
  CONSTRAINT shop_orders_total_chk  CHECK (total >= 0),
  CONSTRAINT shop_orders_status_chk CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
  CONSTRAINT shop_orders_cancel_chk CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE shop_order_lines (
  order_id      BIGINT UNSIGNED NOT NULL,
  line_no       SMALLINT UNSIGNED NOT NULL,
  product_id    BIGINT UNSIGNED NULL,
  product_name  VARCHAR(150)    NOT NULL,
  unit_price    DECIMAL(12,2)   NOT NULL,
  qty           INT UNSIGNED    NOT NULL,
  PRIMARY KEY (order_id, line_no),
  KEY shop_order_lines_product_index (product_id),
  CONSTRAINT shop_order_lines_qty_chk CHECK (qty > 0),
  CONSTRAINT shop_order_lines_order_fk FOREIGN KEY (order_id) REFERENCES shop_orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
```

- The composite primary key keeps all lines of an order together on disk, so reading an order is one short range read.
- The product name and price are copied, so editing a product never rewrites an old order.
- `CHECK` is enforced only from MySQL 8.0.16. Older versions accept the syntax and ignore it.
- `utf8mb4_0900_ai_ci` is a MySQL 8 collation. On MariaDB, check `SHOW COLLATION` first.

## 4. Pick a delete rule for each foreign key

| Relationship | Rule |
| --- | --- |
| Part of the parent (order lines, post tags) | `CASCADE` |
| Business record that must survive (orders of a customer) | `RESTRICT`, and deactivate or anonymize the parent instead |
| Optional link (assigned agent) | `SET NULL` on a nullable column |

In MySQL 8.4 and earlier, cascaded changes do not fire triggers on the child table and are not in the binary log as separate changes. Do not put audit logic behind a cascade.

## 5. Traps to check in every review

- **`UNIQUE` with a nullable column.** `UNIQUE (email, deleted_at)` does not stop two live rows, because `NULL` never equals `NULL`. For soft deletes, make a column that is 1 for live rows and `NULL` for deleted ones:

```sql
ALTER TABLE customers
  ADD COLUMN deleted_at DATETIME NULL,
  ADD COLUMN is_live TINYINT GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL,
  ADD UNIQUE KEY customers_email_live_unique (email, is_live);
```

- **Polymorphic pairs** (`subject_type`, `subject_id`) cannot have a foreign key. Accept orphans and plan a check, or use one nullable foreign key per type with a `CHECK` that exactly one is set.
- **Key type mismatch.** Child and parent columns must have the same integer size and sign. `INT` against `BIGINT UNSIGNED` fails with error 3780.
- **Comma-separated IDs in a text column.** Use a join table. Lists in text cannot be protected by a key.
- **A generic `meta (entity, key, value)` table** for fields known today. It removes types, constraints and useful indexes. Keep it for fields that users define themselves.
- **A nullable column where nobody can say what `NULL` means.** Define it ("not measured yet") or make it `NOT NULL`.
- **Counters** such as `comments_count`. They stay correct only if every writer updates them in the same transaction. Write the repair query from the start.

## 6. Prove it

Load the DDL into an empty database on the same major version as production. Then try to break it: a duplicate, an orphan, a negative amount, an unknown status, an emoji in a name, a parent delete. Each must fail or behave as agreed. Then write the five most common queries and run `EXPLAIN` on them with realistic row counts.

## Report

Give the user the DDL, the list of assumptions, the delete rule for each relationship and why, the queries the indexes serve, and anything left to application code because the database cannot enforce it. Creating tables on a shared or production server needs the user's approval.
