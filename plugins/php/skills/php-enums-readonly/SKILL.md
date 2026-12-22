---
name: php-enums-readonly
description: Introduces enums, readonly properties and classes, and constructor promotion into PHP code where they fit, and converts old class constants and status strings safely. Use when statuses or roles are magic strings, when the user asks to use enums or make a DTO or value object immutable, or on errors such as "is not a valid backing value for enum", "Cannot modify readonly property", "Cannot initialize readonly property" or "Object of class ... could not be converted to string".
license: MIT
---

# PHP enums and readonly

The syntax is easy. The trouble starts at the edges: old rows in the database that no case matches, readonly objects that still change inside, and libraries that cannot write to them.

## 1. Decide if it fits

| Situation | Use |
| --- | --- |
| Fixed set of values the code branches on (status, role, method) | Backed enum |
| Fixed set that is never stored or sent | Pure enum |
| Values an admin can add or rename | Database table, not an enum |
| Values owned by another system (gateway status, courier code) | Enum of what you handle, plus a mapping for unknown values |
| Flags that combine | Array of enum cases, or int constants |
| Data that travels together and never changes | `final readonly class` |
| Object filled in steps, or an ORM entity | Normal class; readonly only on the id and creation date |

## 2. Convert a status column

1. See what is really stored, including typos, old values and case:

```sql
SELECT status, COUNT(*) FROM orders GROUP BY status;
```

2. Write the enum with exactly the stored strings:

```php
enum OrderStatus: string
{
    case Pending = 'pending';
    case Paid = 'paid';
    case Shipped = 'shipped';
    case Cancelled = 'cancelled';

    public function isFinal(): bool
    {
        return match ($this) {
            self::Shipped, self::Cancelled => true,
            self::Pending, self::Paid => false,
        };
    }
}
```

3. Clean or map the odd rows before any code calls `from()`.
4. Replace string comparisons. Search for the literal in PHP, SQL, templates, JavaScript and tests.
5. Remove the old constants last. During the change they can point at the enum: `const PAID = OrderStatus::Paid->value;` works from PHP 8.2.

Leave out `default` in the `match`. Adding a case then fails with `UnhandledMatchError`, and static analysis reports every place to update.

## 3. Read values at the edge

- `from()` throws `ValueError`. Use it for your own data, where a bad value is a bug.
- `tryFrom()` returns null. Use it for requests, imports and webhooks, and handle the null. `tryFrom($x) ?? OrderStatus::Pending` silently turns a refund you did not know about into a pending order.
- In a file with `strict_types=1`, an int-backed `from('1')` throws `TypeError`. Convert request strings first.
- In code from before the enum, comparing a case to a string is quietly false: `OrderStatus::Paid == 'paid'` is false, and so is `in_array('paid', [OrderStatus::Paid])`. This is the most common bug in a half-finished conversion.

What enums cannot do: hold state, be created with `new`, extend anything, be array keys, or be cast to string. Use `->value`. `json_encode()` writes the value of a backed enum and fails on a pure one (returns false, or throws with `JSON_THROW_ON_ERROR`). `serialize()` stores the class and case name, so renaming either breaks cached data and queued jobs; clear or drain them first.

Do not give a case a display label through its name. Put a `label()` method on it, or a translation key.

## 4. Readonly value objects

```php
final readonly class DateRange
{
    public function __construct(
        public DateTimeImmutable $from,
        public DateTimeImmutable $to,
    ) {
        if ($to < $from) {
            throw new InvalidArgumentException('End date is before start date.');
        }
    }

    public function withEnd(DateTimeImmutable $to): self
    {
        return new self($this->from, $to);
    }
}
```

Rules that surprise people:

- **Readonly is shallow.** A `DateTime`, `ArrayObject` or entity inside can still change. Use immutable types inside.
- Array properties are fully protected: `$this->items[] = 1` throws.
- Readonly needs a type and cannot be static. A default value on the declaration is allowed only from PHP 8.6; before that, use a promoted parameter default.
- A readonly class can only extend a readonly class, and the reverse.
- Up to PHP 8.3 a readonly property can be set only from inside the class that declares it, not from a child. From 8.4 it is `protected(set)`, so a child can set it.
- Writing it in a clone is allowed only inside `__clone()` (8.3+), or with `clone($this, ['to' => $to])` (8.5+). On 8.1 and 8.2 build a new object.
- `clone()` with properties does not run the constructor, so the check above is skipped. Prefer `new self(...)` when there are rules to keep.

If outside code should read but not write, and the class itself must change the value, use `public private(set)` (8.4+) instead of readonly.

## 5. Constructor promotion

Good for services and value objects. Skip it when the property type differs from the parameter type, when the value needs conversion before storing, or when the parameter list is long because the class does too much. Promotion does not go on `callable` types, variadics or abstract constructors.

Public promoted names become part of the API through named arguments: renaming `$from` breaks `new DateRange(from: ...)`.

## 6. Framework edges

- ORMs that create objects without the constructor may be unable to write readonly properties again on refresh. Test load, refresh and lazy loading before converting entities.
- Mocking tools cannot extend final classes. Build the real value object in tests, which is simpler anyway.
- Lists for select boxes come from `array_column(OrderStatus::cases(), 'value', 'name')`.

## Report

State which strings became enums, the stored values that matched no case and what was done with them, classes made readonly, the minimum PHP version now needed, and caches or queues to clear at deploy. Updating stored rows needs the user's approval.
