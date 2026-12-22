---
name: laravel-attribute-casts
description: Chooses and writes Eloquent casts, custom cast classes, value objects and accessors in Laravel for money, decimals, dates, time zones, enums, JSON and encrypted fields. Use when totals are off by a cent, a decimal comes back as a string, dates shift by hours, a JSON column will not update, an enum throws "is not a valid backing value", or a model looks dirty when nothing changed. For PHP money rules outside Eloquent use php-money-calculations.
license: MIT
---

# Laravel attribute casts

Casts decide what type your code sees and what the database stores. A wrong cast is quiet: money becomes a float, a date moves by five hours, a JSON update is lost. Check what the column really is before choosing.

## 1. Look at the column and the data

Read the migration and the real column type (`SHOW CREATE TABLE`). Look at a few stored values, including odd ones: empty strings, `0000-00-00`, legacy status words, JSON stored as text. A cast is applied on every read, so one bad row can break a whole page.

## 2. Pick the cast

| Data | Store as | Cast |
| --- | --- | --- |
| Money | Integer minor units (paisa, cents) plus a currency column | Custom cast to a money value object |
| Exact decimal such as a rate | `DECIMAL(p,s)` | `'decimal:4'`, which returns a **string** |
| Status or type | String column | Backed enum class |
| Moment in time | `TIMESTAMP` or `DATETIME` in UTC | `'datetime'` or `'immutable_datetime'` |
| Calendar date, no time | `DATE` | `'date'` or `'immutable_date'` |
| Small structured settings | `JSON` | `AsArrayObject::class` or `AsCollection::class` |
| Secret that must be read back | `TEXT` | `'encrypted'` or `'encrypted:array'` |
| Password | String | `'hashed'` |

## 3. Money

Floats cannot hold `0.1` exactly. `'decimal:2'` avoids that on read, but the moment someone writes `$order->total + 0.2` PHP converts to float again. Store integer minor units and wrap them:

```php
class AsMoney implements CastsAttributes
{
    public function get(Model $model, string $key, mixed $value, array $attributes): ?Money
    {
        return $value === null ? null : new Money((int) $value, $attributes['currency']);
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): array
    {
        if ($value === null) {
            return [$key => null];
        }

        if (! $value instanceof Money) {
            throw new InvalidArgumentException("{$key} must be a Money object.");
        }

        return [$key => $value->minor, 'currency' => $value->currency];
    }
}
```

- Make the value object `readonly` and give it arithmetic methods that refuse mixed currencies.
- Implement `JsonSerializable` so API output is `{"minor":1500,"currency":"PKR"}` and not an empty object.
- Rejecting plain numbers in `set()` is deliberate: it stops `$order->total = 15` meaning 15 rupees in one place and 15 paisa in another.
- Aggregates skip casts. `Order::sum('total')` returns a string or integer of minor units; wrap it yourself.

## 4. Dates and time zones

- Keep `config('app.timezone')` at `UTC` and the database session in UTC. Convert to the user's zone only for display: `$order->created_at->setTimezone($user->timezone)`.
- A Carbon value passed to `where()` is written in its own zone without conversion. `CarbonImmutable::parse('2026-12-01', 'Asia/Karachi')` compares as `2026-12-01 00:00:00` against UTC data, five hours off. Call `->utc()` first.
- `datetime:Y-m-d` changes only the JSON format, not storage.
- Use `immutable_datetime` where code does arithmetic, so `$due->addDays(3)` cannot change the model by accident.

## 5. Enums

```php
protected function casts(): array
{
    return ['status' => OrderStatus::class];
}
```

- An unknown value in the database throws `ValueError` on read, for example a legacy `'legacy'` status. Clean the data or add the case before deploying the cast.
- Assigning a string that is not a case also throws. Validate input with `Rule::enum()`.
- Query builder `update()` and `where()` accept enum cases directly.

## 6. JSON columns

- With the plain `array` cast, `$model->options['key'] = 1` does nothing (indirect modification). Copy, change, assign back, or use `AsArrayObject`.
- `update(['options->theme' => 'dark'])` writes one key, but the key must be listed in fillable as `options->theme`.
- Query `update()` (`Order::query()->update([...])`) skips casts and mutators. An encrypted or custom cast is not applied, so a mass update can write plain text into an encrypted column.
- Comparing JSON as strings makes a model dirty when only key order changed. Laravel compares decoded values for JSON casts, but custom casts must return equal values for equal data or every save writes.

## 7. Encrypted casts

The column must be `TEXT`, the value cannot be searched or indexed, and it depends on `APP_KEY`. Before rotating the key, set `APP_PREVIOUS_KEYS` so old values still decrypt, then re-save rows. Losing the key loses the data: confirm the key is in the backup plan.

## 8. Accessors

Use `Attribute::make(get: ...)` for derived values such as `full_name`. Add `->shouldCache()` for expensive ones. Do not hide queries inside accessors; they run once per model in a list. Append them to JSON with `$appends` only when every response needs them.

## 9. Prove it

Test a round trip: save, `refresh()`, compare. Assert `isDirty()` is false right after loading. Test `null`, zero, a large value, a negative refund, and the API JSON shape. For dates, run one test with the app clock just before midnight in the user's zone.

## Report

List each attribute with its column type, cast and reason, any data cleanup needed before deploy, the JSON output change for API clients, and the tests. Changing a money column to minor units is a migration on live data and needs the user's approval and a backup.
