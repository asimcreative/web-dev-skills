---
name: laravel-audit-log
description: Records who changed what and when in a Laravel app with an audit table, model events or a package, while keeping passwords, tokens and personal data out of the log. Use when a client asks who changed a price or deleted a record, when an audit trail misses bulk updates, when the audit table holds secrets or grows without limit, or when choosing between a hand-made trait and spatie/laravel-activitylog or owen-it/laravel-auditing. For application logs use laravel-logging.
license: MIT
---

# Laravel audit log

Audit logs fail in two opposite ways: they miss changes made outside Eloquent events, and they store too much, including password hashes, tokens and full customer records that now live forever in a second table.

## 1. Agree what must be answered

Ask for the real questions: "who changed this price", "who exported customers", "what did this order look like on 3 March". List the models and actions (create, update, delete, restore, login, export, permission change), how long records must be kept, and who may read them. Reading an audit log is itself sensitive.

## 2. Package or own trait

| Option | Fits |
| --- | --- |
| Own trait and table | A few models, fixed fields, full control of what is stored |
| `spatie/laravel-activitylog` | Activity feed plus model changes, custom actions with `activity()->log()` |
| `owen-it/laravel-auditing` | Model change audits with drivers and redaction options |

Check each package's current PHP and Laravel requirements in Composer before choosing. Whatever you pick, the rules below still apply.

## 3. Store an allow list, not everything

```php
trait Audited
{
    /** @return list<string> */
    abstract public function auditable(): array;

    public static function bootAudited(): void
    {
        static::created(fn (Model $m) => $m->audit('created', [], $m->getAttributes()));
        static::updated(fn (Model $m) => $m->audit('updated', $m->getPrevious(), $m->getChanges()));
        static::deleted(fn (Model $m) => $m->audit('deleted', $m->getAttributes(), []));
    }

    public function audit(string $event, array $old, array $new): void
    {
        $old = Arr::only($old, $this->auditable());
        $new = Arr::only($new, $this->auditable());

        if ($event === 'updated' && $new === []) {
            return;
        }

        Audit::create([
            'auditable_type' => $this->getMorphClass(),
            'auditable_id' => $this->getKey(),
            'event' => $event,
            'user_id' => auth()->id(),
            'old' => $old ?: null,
            'new' => $new ?: null,
            'request_id' => Context::get('request_id'),
        ]);
    }
}
```

- **Allow list per model.** A deny list misses the next column someone adds, such as `api_token`. Packages offer the same choice; use their include option, not only exclude.
- **Old values:** in the `updated` event both `getOriginal()` and `getPrevious()` return them. Only `getPrevious()` still does after the save has finished, so prefer it.
- **Skip empty updates**, such as a save that only touched `updated_at`.
- **Store the morph alias**, with a morph map, so a class rename does not orphan history.
- **Personal data:** store ids and changed fields only. If an email change must be audited, consider storing a hash or a masked form and confirm with the user what privacy rules apply.
- Raw values are stored, so a cast enum is saved as its string value.

## 4. Changes the events never see

Model events do not fire for `Model::query()->update()`, `upsert`, `insert`, `delete()` on a query, `DB::table()`, raw SQL, pivot `sync`, or `MassPrunable`. Search for these on audited tables:

```bash
grep -rnE "(::query\(\)|->where\([^)]*\))->(update|delete)\(|upsert\(|DB::table\('(orders|products)'\)" app/ database/
```

For each hit either load and save models in chunks, or write one audit row for the bulk action with the filter and count. For tables where nothing may escape, add a database trigger or use the database's own audit feature instead.

## 5. Who and from where

- `auth()->id()` is null in queue jobs and commands. Pass the acting user into the job, or put it in `Context` so it travels with the job.
- Record a request or job id so related rows can be grouped.
- Store IP and user agent only if the questions need them; they are personal data too.

## 6. Make it tamper resistant and fast

- Write only: no update or delete routes, and a database user without `UPDATE` and `DELETE` on the audit table if the user wants real protection.
- Index `(auditable_type, auditable_id, id)` for "history of this record" and `(user_id, created_at)` for "what did this person do".
- Writing in the same transaction keeps the audit consistent with the change. Queuing it is faster but can lose rows; choose with the user.
- Plan retention: prune with `MassPrunable` or archive monthly. An audit table often becomes the largest table in the app.

## 7. Test

Assert one row per real change with the right old and new values, no row for an update that changed nothing, no secret column ever in the table (search the JSON for a known token), the acting user recorded from a queued job, and a documented bulk path that writes its summary row.

## Report

List audited models and fields, excluded fields and why, bulk paths found and how each is covered, retention, who can read the log, and the tests. Deleting or rewriting existing audit data needs the user's approval.
