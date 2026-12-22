---
name: php-date-time-zones
description: Stores, converts, compares and calculates dates in PHP correctly across time zones and daylight saving time. Use when times are off by some hours, a date shows one day early or late, reports miss orders near midnight, reminders fire at the wrong hour after a clock change, adding a month skips to the wrong date, "DateMalformedStringException" or "Failed to parse time string" appears, or DateTime objects change unexpectedly.
license: MIT
---

# PHP date and time zones

Date bugs come from treating three different things as one: a moment, a local plan, and a calendar date. Decide which one each field is, and most of the rest follows.

## 1. Classify the value

| Kind | Example | Store as |
| --- | --- | --- |
| Moment that happened | Order placed, login | UTC datetime |
| Future plan at a local time | Clinic visit at 10:00, daily report at 08:00 | Local datetime **and** zone name (`Europe/London`) |
| Calendar date | Birthday, due date, holiday | `DATE`, no time and no zone |
| Length of time | 90 minutes | Integer seconds |

A future plan stored only in UTC goes wrong when a government changes its clock rules. Compute the UTC value from the local time again after a zone data update.

Store a zone name, not an offset. `+01:00` does not know when summer time ends.

## 2. Find out what the system does now

Before fixing "wrong by 5 hours", print each layer. Two wrong settings often cancel out:

```bash
php -r 'echo date_default_timezone_get(), " ", timezone_version_get(), " ", date("c"), PHP_EOL;'
date
mysql -e "SELECT @@global.time_zone, @@session.time_zone, NOW(), UTC_TIMESTAMP();"
```

- CLI and web can use different `php.ini` files, so cron writes other times than the website.
- MySQL `TIMESTAMP` columns convert with the session time zone; `DATETIME` columns store exactly what you send. Set the session zone on connect, for example `SET time_zone = '+00:00'`.
- `NOW()` in SQL uses the database zone, `date()` the PHP zone. Mixing them in one column gives rows with two meanings.

If old rows are wrong, find the date from which they are right before converting anything, and convert once.

## 3. Work with DateTimeImmutable

`DateTime` changes in place, so `$end = $start->modify('+1 day')` moves `$start` too. Use `DateTimeImmutable` and keep the result, because calling `modify()` without assigning it does nothing.

```php
$utc = new DateTimeZone('UTC');
$shop = new DateTimeZone('Europe/London');

$placedAt = new DateTimeImmutable($row['placed_at'], $utc);
echo $placedAt->setTimezone($shop)->format('d M Y H:i');
```

- `new DateTimeImmutable($string, $zone)` only labels a string that has no zone. If the string carries an offset or is a timestamp such as `@1767225600`, the zone argument is ignored.
- `setTimezone()` converts for display and keeps the same moment.
- `==`, `<` and `>` compare moments, whatever the zone. `===` compares object identity.
- Convert at the edges: input to UTC on the way in, UTC to the user's zone on the way out.

## 4. Parse strictly

`strtotime('03/04/2026')` is 4 March, because slashes mean US order. An empty string means now. State the format:

```php
function parseDate(string $value): ?DateTimeImmutable
{
    $date = DateTimeImmutable::createFromFormat('!d/m/Y', $value, new DateTimeZone('UTC'));

    return $date !== false && $date->format('d/m/Y') === $value ? $date : null;
}
```

- The `!` sets missing fields to zero. Without it the current time of day is filled in, and date comparisons fail at random.
- The second check is needed because 31/02/2026 is accepted and becomes 3 March.
- From PHP 8.3 a bad string in the constructor throws `DateMalformedStringException`.
- `0000-00-00` from old MySQL data parses to 30 November of year -1. Convert those to `NULL` first.

## 5. Calculate

**Months.** 31 January plus one month is 3 March. For billing, keep the original day and cap it at the length of the month:

```php
function addMonths(DateTimeImmutable $start, int $months): DateTimeImmutable
{
    $first = $start->modify('first day of this month')->modify(sprintf('%+d months', $months));
    $day = min((int) $start->format('j'), (int) $first->format('t'));

    return $first->setDate((int) $first->format('Y'), (int) $first->format('n'), $day);
}
```

Always calculate from the first date, not from the last invoice, or the 31st turns into the 28th for good.

**Days and hours differ.** On a clock change a day has 23 or 25 hours. `+1 day` keeps the clock time. For real elapsed hours use `add(new DateInterval('PT24H'))` or add seconds to the timestamp. Do not use `modify('+24 hours')` for this: on PHP 8.3 it kept the clock time across a change, unlike `PT24H`.

**Times that do not exist.** In spring, 02:30 may be skipped; PHP moves it to 03:30. In autumn, 01:30 happens twice and PHP takes the first. Do not schedule daily jobs between 01:00 and 03:00 local time.

**Differences.** `diff()->days` is the total number of days; `diff()->d` is only the part left after months. For "days left" compare two dates at midnight in the same zone, or 23 hours counts as 0 days.

## 6. Query a local day

"Orders of 5 March" is a range in UTC. Do not wrap the column in `DATE()`, which uses the wrong zone and no index:

```php
$from = new DateTimeImmutable('2026-03-05 00:00', $shop);
$to = $from->modify('+1 day');
$stmt = $pdo->prepare('SELECT id, total FROM orders WHERE placed_at >= ? AND placed_at < ?');
$stmt->execute([
    $from->setTimezone($utc)->format('Y-m-d H:i:s'),
    $to->setTimezone($utc)->format('Y-m-d H:i:s'),
]);
```

Use `>=` and `<`. `BETWEEN ... '23:59:59'` misses rows with fractions of the last second.

## 7. Output

- For APIs send `DateTimeInterface::ATOM`, such as `2026-03-05T10:00:00+00:00`. The constant called `ISO8601` lacks the colon in the offset, and strict clients reject it.
- `Y` is the year; `o` is the ISO week year. Mixing `W` with `Y` gives the wrong year around 1 January.
- `strftime()` is deprecated since 8.1. For month names in another language use `IntlDateFormatter`.

## 8. Test

Inject a clock instead of calling `new DateTimeImmutable()` in rules. Cover the last day of a month, 29 February, both clock changes in the user's zone, 23:30 local time, and a server set to a different zone:

```bash
php -d date.timezone=America/New_York vendor/bin/phpunit
php -d date.timezone=Asia/Karachi vendor/bin/phpunit
```

## Report

Say what kind each date field is, the zone used by PHP, the database and the server, the cause of the wrong values, how many stored rows are affected and from which date, and the tests added. Changing stored dates needs a backup and the user's approval.
