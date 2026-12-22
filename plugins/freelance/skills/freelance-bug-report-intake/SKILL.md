---
name: freelance-bug-report-intake
description: Turns client messages such as "the site is broken" or a cropped screenshot into a reproducible bug report with priority, evidence and the few questions worth asking. Use when a fault is reported by chat, voice note or phone, when several problems arrive in one message, when it cannot be reproduced, when everything is called urgent, or when it is unclear whether it is a fault or a new wish.
license: MIT
---

# Freelance bug report intake

Clients describe the feeling and not the fault: "nothing works". Asking for "steps to reproduce" gets silence. Do your own looking first, then ask one question which only the client can answer.

## 1. First answer, within minutes

```text
Thanks, I see it. I am checking the checkout now and will write again by 15:30.
Orders by phone still work as usual? Then please use that until then.
```

This says: received, being handled, next time, a way to keep working. It promises no solution and no cause.

Before anything else, decide if this is an emergency: the site is down, money or orders are lost, personal data is visible, or a hacked page. Then stop the intake and act, with the user informed. **Do not delete files or logs on a hacked site.** They are needed to find the entry.

## 2. Look for yourself, 10 minutes

Before you ask, check:

1. Open the page as a visitor, in a private window, on a phone size.
2. What changed? The last deploy, plugin updates, content edits, expired card, domain or certificate.
3. Logs around the reported time: server, application, payment, mail.
4. Is it down for all, or for one person?
5. Is the same thing already in the list?

```bash
git log --since="3 days ago" --oneline
curl -sS -o /dev/null -w "%{http_code} %{time_total}s\n" https://www.example.com/checkout
echo | openssl s_client -connect www.example.com:443 -servername www.example.com 2>/dev/null | openssl x509 -noout -enddate
```

Reading is fine on a live site. Do not place test orders, clear caches or switch plugins there without agreement.

## 3. Split the message

"The site is slow and Ahmed can't log in and also can we have a blue button" is three things: a performance problem, a login fault and a wish. Give each its own number. Answer with the list, so that the client sees that nothing was lost.

Sort each one:

| Kind | Test |
| --- | --- |
| Fault | Worked before, or differs from the agreed behaviour |
| Outside | Provider, hosting, browser extension, wrong data entered |
| Question | It works, but it is not clear how |
| Wish | Never agreed. Goes to freelance-change-request |

Do not start with "that is not my fault". First find out what it is, then talk about who pays.

## 4. Ask questions people can answer

At most three at once, and never something you can look up.

| Instead of | Ask |
| --- | --- |
| Steps to reproduce? | What did you click just before it went wrong? |
| Which browser and version? | Phone or computer? Could you send a photo of the whole screen, with the address on top? |
| Is it reproducible? | Does it happen each time, or did it happen once? |
| What is the expected behaviour? | What did you want to see at this point? |
| Error message? | Is there a text on the screen? Please copy it or take a photo |
| When? | About what time? I look into the log for that minute |
| Which user? | Which order number or email was it? (Not the password, please) |

For hard cases, ask for a 30-second screen recording, or look together in a call. Tell clients never to send passwords or full card numbers. If one arrives, ask them to change it and delete the message.

## 5. Write the report

```text
#58  Checkout: "Place order" does nothing with coupon EID10
Reported by   Emma, 6 May, 14:10, WhatsApp
Where         /checkout, live site, iPhone and Windows Chrome
Steps         1. Product 210 into the cart
              2. Coupon EID10
              3. Cash on delivery, Place order
Seen          Button spins, no order, no message. Server answers 500
Expected      Order is created with 10 percent off
How often     Always with this coupon. Never without a coupon
Since         About 5 May, 18:00, after the plugin update
Effect        11 failed attempts in the log since then (count of 500 errors)
Evidence      Log line at 14:07:32, screenshot
Way around    Coupon switched off, staff give the discount by phone
Priority      High
Not checked   Android, card payment with coupon
```

Separate **seen** from **believed**. "Probably the coupon plugin" goes under a note and not in the title. Whoever fixes it may otherwise look in the wrong place for an hour.

If it cannot be reproduced: write what was tried, add logging that will catch the next case, and tell the client what to note when it happens again. Do not close it silently, and do not claim to have fixed it.

## 6. Priority by effect, not by tone

| Level | Meaning | Example |
| --- | --- | --- |
| Critical | No orders, data exposed, all users stopped | Site down, payment fails for all |
| High | An important task fails for many, no good way around | Checkout with coupon |
| Normal | Annoying, or a way around exists | Wrong total in an email copy |
| Low | Looks, rare case | Icon out of line on an old tablet |

The client may say how it hurts the business and can raise the level. If five things are "urgent", ask: "If only one could be fixed today, which one?" Agree reaction times beforehand, in the care plan, and not during an outage.

## 7. Close the loop

```text
#58 is fixed. The coupon stopped the checkout after an update on 5 May.
I tested orders with and without a coupon, on phone and computer.
Please try one order yourself. From the log, 11 attempts failed between
5 and 6 May. I can send you the times, so you can call customers you recognise.
```

Say what was wrong in one plain sentence, what was tested, and what the client should do. Tell them the effect too, even when it is unpleasant. Wait for their "works" before closing.

Three reports on the same area in a month show a deeper problem. Tell the user, with the numbers, instead of repairing the fourth.

## Report

Return the numbered reports, the kind and priority of each, the questions for the client in one message, what you checked and what you could not, and the first answer to send. Get approval before you change the live site, contact the client, or use customer data to test.
