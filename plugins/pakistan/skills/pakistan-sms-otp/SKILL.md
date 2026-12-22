---
name: pakistan-sms-otp
description: Builds or repairs one-time codes by SMS or WhatsApp for Pakistani mobile numbers, with hashing, attempt limits and a spending cap. Use when OTPs do not arrive on Jazz, Zong, Telenor or Ufone, when the SMS bill jumps overnight, when codes are stored in plain text or can be guessed, when the sender name shows as a random number, or when an Urdu SMS costs double. For number formats use pakistan-mobile-numbers.
license: MIT
---

# Pakistan SMS OTP

An OTP endpoint is a public button that spends your money. Without limits, one script can empty the SMS balance in a night. The second common fault is a code that can be guessed, because attempts are counted after the check or per browser session.

## 1. Choose the channel

| Channel | Good | Watch |
| --- | --- | --- |
| Local SMS gateway | Local price, branded sender after approval | Quality differs by network. Ask about each one |
| International SMS provider | Good API and reports | Sender ID may be replaced by a random number, price per message |
| WhatsApp authentication template | Arrives on data, clear sender | Paid per message, fixed wording, not every customer uses it |
| Voice call | Works on any phone | Slow, best as a last option |

Ask the gateway in writing: price per part, delivery report, a direct route or resold, which networks replace the sender name, documents and time for a branded sender, messages per second, and what happens at zero balance. Rules for bulk SMS come from the PTA. The gateway must tell you what applies today.

Hide the provider behind one method, `send($e164, $text): bool`. Shops change gateway often. The provider delivers. It never creates or checks codes.

## 2. The message

```text
Example Store: your code is 482913. Valid for 5 minutes. Do not share it with anyone.

@www.example.com #482913
```

- The last line lets iOS and Android browsers fill in the code. The domain must match the page.
- **Stay in one part.** Plain Latin text has 160 characters in one part. A single Urdu letter, curly quote or emoji switches the whole message to 70. An Urdu OTP often costs two or three parts, so test the length, or use Roman Urdu or English.
- No links and no marketing. Both raise the chance of filtering.
- Put the code early, so it shows in the notification.

## 3. Rules that hold

| Rule | Start value | Why |
| --- | --- | --- |
| Code from `random_int()` | 6 digits | `rand()` can be predicted |
| Life | 5 minutes | Slow networks need more than one minute |
| Wrong attempts per code | 5 | Then the code is dead |
| Wait before resend | 60 seconds | Stops double clicks |
| Sends per number per hour | 5 | Cost and guessing |
| Sends per IP per hour | 10 to 30 | Mobile operators put many users behind one IP, so not too low |
| Sends for the whole site per hour and day | Set from real traffic | The only limit that stops a distributed attack |
| Numbers allowed | Pakistani mobiles only, unless foreign users exist | Premium foreign numbers are how attackers earn |

When the site limit is reached, stop sending, alert a person and offer another way in. Do not lift it automatically.

Store only a keyed hash that includes the number and the purpose, so a login code cannot confirm a password change:

```php
function otpHash(string $e164, string $purpose, string $code): string
{
    $key = base64_decode((string) getenv('OTP_KEY'), true);
    if ($key === false || strlen($key) < 32) {
        throw new RuntimeException('OTP_KEY is missing or too short.');
    }

    return hash_hmac('sha256', $e164 . '|' . $purpose . '|' . $code, $key);
}

function verifyOtp(PDO $db, string $e164, string $purpose, string $code): bool
{
    // Count the attempt first. Checking first lets parallel requests share one count.
    $count = $db->prepare('UPDATE otp_codes SET attempts = attempts + 1
        WHERE phone = ? AND purpose = ? AND used_at IS NULL AND attempts < 5 AND expires_at > UTC_TIMESTAMP()');
    $count->execute([$e164, $purpose]);
    if ($count->rowCount() !== 1) {
        return false;
    }
    $use = $db->prepare('UPDATE otp_codes SET used_at = UTC_TIMESTAMP()
        WHERE phone = ? AND purpose = ? AND used_at IS NULL AND code_hash = ?');
    $use->execute([$e164, $purpose, otpHash($e164, $purpose, $code)]);

    return $use->rowCount() === 1;
}
```

This needs one row per number and purpose: `UNIQUE (phone, purpose)`. A new code replaces the row and resets `attempts`, so the hourly send limit is also the limit on guesses. Six digits, five attempts and five sends give 25 guesses in a million per hour.

## 4. Before the send

1. Normalise the number to one form first. Otherwise `0300...` and `+92300...` have separate limits.
2. Require a CSRF token or nonce, and a real context: a cart with items, or a started signup.
3. Reserve the counters, then call the gateway with a short timeout. Counting after the call lets parallel requests through.
4. Answer the same way for known and unknown numbers on login and password reset. "Number not registered" is a customer list for anyone who asks.
5. Add a CAPTCHA only after unusual traffic. It costs real users.

If the gateway fails, say "We could not send the code. Try again or call us." Do not return success, and do not show or log the code to be helpful.

## 5. The form

```html
<label for="otp">6 digit code</label>
<input id="otp" name="otp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="12" dir="ltr" required>
```

One field, not six boxes. Six boxes often break pasting, autofill and screen readers. Accept spaces and Urdu digits, and clean them on the server. Show the number with a "Change" link, since a typing error is a usual reason for "no code". Show a countdown to resend, and after the second failure offer WhatsApp or a call.

## 6. When codes do not arrive

Work in this order, on one real number per network:

1. Was the number changed to the form this gateway wants? `92300...` and `0300...` are not equal to every gateway.
2. Does the gateway's log show accepted, delivered or rejected? HTTP 200 often means "received your request", with an error in the body.
3. Is there balance? Is the sender name approved for **that** network?
4. Did the customer block promotional messages, or does the gateway send OTPs on a promotional route? Ask for the transactional one.
5. Was the text changed after template approval?
6. Is only one network affected? Then it is the route. Send the gateway message IDs and times, not "SMS is not working".

Track sent, delivered, verified, and median seconds until verified. "Verified" is the honest number, because delivery reports can be wrong. Take the network from the delivery report. The prefix does not prove it.

## 7. Test

Parallel guesses (20 at once must still give 5 attempts), an expired code, a used code, another purpose, another number, the site limit, a gateway timeout, a landline. Use a fake sender in tests. An automated test must never send a real SMS.

## Report

Give the channel and gateway, limits set, where codes and keys live, the cost per message with part count, delivery results per network, and the alert for unusual spending. Ask before you send to real numbers, buy credit, change the live gateway or raise a limit.
