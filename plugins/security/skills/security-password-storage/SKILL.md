---
name: security-password-storage
description: Stores passwords with current Argon2id or bcrypt settings, upgrades old MD5, SHA-1 or phpass hashes without forcing every user to reset, and reviews the reset flow. Use when a users table holds md5() or plain text passwords, when choosing hash cost or password rules, migrating users to Laravel or WordPress, or checking whether password reset tokens are safe. For throttling and lockout use security-login-protection.
license: MIT
---

# Password storage and reset

New code usually hashes correctly. The trouble is in the old rows, the cost nobody raised, and a reset link that is weaker than the password it replaces.

## 1. Look at what is stored

Never print whole hashes. The start and the length are enough:

```sql
SELECT LEFT(password, 7) AS prefix, CHAR_LENGTH(password) AS len, COUNT(*) AS users
FROM users GROUP BY prefix, len ORDER BY users DESC LIMIT 20;
```

| Prefix, length | Meaning | Action |
| --- | --- | --- |
| `$argon2id` | Good | Check the parameters |
| `$2y$12$`, `$2b$12$`, 60 | bcrypt, cost 12 | Fine |
| `$2y$08$` or lower | bcrypt, cost too low | Raise at next login |
| `$wp$2y$` | WordPress 6.8+ bcrypt with a pre-hash | Good; other apps cannot verify it directly |
| `$P$`, 34 | Old WordPress phpass | Rehash at login |
| Many different prefixes, 32 or 40 characters, hex | MD5 or SHA-1 | Wrap now (step 3) |
| Anything readable | Plain text or encrypted | Stop and fix today, treat as exposed |

If the query groups badly because raw hashes all differ, group by length only.

## 2. Settings for new hashes

- **Argon2id:** at least 19 MiB memory, 2 passes, 1 thread (OWASP minimum). More memory is better if the server can carry it.
- **bcrypt:** cost 10 is the minimum; use 12, or the highest that stays well under a second on the production server. PHP 8.4 raised its default from 10 to 12, so on 8.3 and older set the cost yourself.
- **PBKDF2-HMAC-SHA256:** 600,000 rounds, only when FIPS rules require it.

Multiply memory by simultaneous logins before choosing. PHP's own Argon2 default is 64 MiB and 4 passes, so 30 logins at once need about 2 GB. Throttle logins as well, because hashing is work an outsider can make you do.

bcrypt reads only the first 72 **bytes**. Two long passphrases with the same beginning would match, and Urdu, Arabic or emoji use several bytes per character. Refuse passwords over 72 bytes, or use Argon2id. Do not run a plain SHA-256 before bcrypt: raw output can contain a zero byte, and old leaked hashes become usable. Store hashes in `VARCHAR(255)`.

## 3. Upgrade old hashes without a mass reset

Waiting for each user to log in leaves weak hashes in the table for years. Wrap all of them at once: bcrypt or Argon2id over the existing MD5 value. Then replace the wrapped hash with a direct one at the next login.

Add a column `password_scheme`, back up the table, run the wrap in batches, and verify like this:

```php
function verifyAndUpgrade(PDO $db, array $user, #[\SensitiveParameter] string $password): bool
{
    $options = ['memory_cost' => 19456, 'time_cost' => 2, 'threads' => 1];
    $scheme = $user['password_scheme'];

    $ok = match ($scheme) {
        'md5' => hash_equals(strtolower($user['password']), md5($password)), // not wrapped yet
        'argon2id(md5)' => password_verify(md5($password), $user['password']),
        default => password_verify($password, $user['password']),
    };
    if (!$ok) {
        return false;
    }

    if ($scheme !== 'argon2id' || password_needs_rehash($user['password'], PASSWORD_ARGON2ID, $options)) {
        $db->prepare('UPDATE users SET password = ?, password_scheme = ? WHERE id = ? AND password = ?')
            ->execute([password_hash($password, PASSWORD_ARGON2ID, $options), 'argon2id', $user['id'], $user['password']]);
    }

    return true;
}
```

- Set `password_scheme = 'md5'` on every old row first. Rows the wrap job has not reached keep that value, so the first branch lets those users log in while it runs. `hash_equals` compares in constant time, and `strtolower` covers hex stored in capitals, since `md5()` returns lowercase. Lowercase the same way before wrapping.
- The wrap job writes `password_hash(strtolower($md5), ...)` and `'argon2id(md5)'` with the same `WHERE id = ? AND password = ?` guard, so it never overwrites a row that a login just upgraded.
- If the old code added a salt, trimmed the password or changed its case, repeat that exactly in the legacy branches.
- The scheme must come from the column, not from the shape of the hash. Otherwise someone holding an old MD5 dump could log in with the hash itself.
- The `AND password = ?` stops a slow request from overwriting a password that was just changed.
- Remove MD5 values from backups, exports and staging copies too. After an agreed period, clear hashes that were never upgraded and ask those users to reset.
- Wrapping takes real time: a quarter of a second for each of 100,000 users is about 7 hours on one core. Run it as a resumable job.

Laravel rehashes on login when the cost changes, but refuses a hash from another algorithm unless `HASH_VERIFY=false`. For wrapped hashes use a custom user provider during the transition. Check that `Hash::make()` is not applied twice when the model already has the `hashed` cast.

## 4. Password rules

Current NIST guidance (SP 800-63B-4) says:

- At least 15 characters when the password is the only factor, 8 when a second factor is also required.
- Refuse common and leaked passwords, and say why. The Pwned Passwords range API needs only the first 5 characters of the SHA-1, so the password never leaves the server.
- No rules about mixing character types, no forced change every 90 days. Force a change when there is evidence of a leak.
- Allow paste and password managers, spaces and long values.

In Laravel: `Password::min(15)->uncompromised()`. Decide what happens when that service cannot be reached. Laravel lets the password through, which is usually right.

## 5. Review the reset flow

- Same message and similar timing whether or not the account exists. Queue the email, so sending does not reveal it.
- Token from `random_bytes(32)`, stored only as a SHA-256 hash, valid for 60 minutes or less, one use, and replaced by a newer request. A fast hash is fine here because the token is random.
- Build the link from a configured site address, never from the `Host` header. Otherwise a forged header sends the token to another domain.
- `Referrer-Policy: no-referrer` and no analytics or third-party scripts on the reset page, since the token is in the URL.
- Require a click on a button to use the token. Mail scanners open links in advance and would consume it.
- After the change: end all sessions and remember-me tokens, delete other reset tokens, and send a notice to the account's address. Do not skip the second factor.
- Changing the email address needs the current password and a notice to the **old** address. Otherwise it is a way around everything above.

## 6. Tests

- An old MD5 user, wrapped or not yet wrapped (also with uppercase hex), logs in once, the row then says `argon2id`, and the second login works.
- The MD5 string itself does not work as a password.
- A wrong password never changes the row.
- A reset token fails on second use, after expiry, and for another account.
- Reset requests for known and unknown addresses give the same body and status.
- A login still works for a password with a leading space and with non-Latin letters.

## Report

Counts by scheme before and after (no hashes), chosen parameters with the time measured on the server, the reset flow findings, and what remains for users who have not logged in. Get approval and a backup before the wrap job, before clearing old hashes, and before any email to users. If plain text passwords were stored, say that they must be treated as exposed.
