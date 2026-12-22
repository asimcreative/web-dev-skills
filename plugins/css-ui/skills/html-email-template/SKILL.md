---
name: html-email-template
description: Builds or repairs HTML emails that render in classic and new Outlook, Gmail, Apple Mail and phones, with tables, inlined CSS, bulletproof buttons and dark mode handling, and checks them with a script. Use when an email looks broken in Outlook, Gmail shows "message clipped", styles are ignored, images appear huge, a button has no background, dark mode makes text unreadable, or a transactional template must be built. For sending, bounces and DNS see email-api-delivery and cpanel-email-dns.
license: MIT
---

# HTML email template

Email HTML is a separate platform. Classic Outlook on Windows lays out with a word processor engine, Gmail rewrites and limits CSS, and every client handles dark mode differently. Write for the weakest client, then improve for the others. In December 2026 Microsoft said classic Outlook for Windows stays supported until at least 2035 (Message Center notice MC1594989), so plan to support both Outlook engines for years.

## 1. Learn the facts first

- Which clients the audience uses. The sending service's reports show this; without data assume Gmail (web and app), Apple Mail on iPhone, and both Outlooks for business mail.
- The template language of the sender (Handlebars, Liquid, Blade, the provider's own tags) and how variables are escaped. Customer names and addresses must be HTML-escaped.
- Whether it is transactional or marketing. Marketing mail needs an unsubscribe link and the one-click unsubscribe headers handled by the sending side.

## 2. Structure that works everywhere

```html
<!DOCTYPE html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>Your order 1042 is confirmed</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style>
  @media (max-width: 620px) { .stack { display: block !important; width: 100% !important; } }
</style>
</head>
<body style="margin:0; padding:0; background:#f3f4f6;">
<div style="display:none; max-height:0; overflow:hidden;">Arriving Thursday. Track it any time.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f4f6;">
  <tr><td align="center" style="padding:24px 12px;">
    <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px; background:#ffffff;">
      <tr><td style="padding:24px; font-family:Arial, Helvetica, sans-serif; font-size:16px; line-height:24px; color:#1f2933;">
        <h1 style="margin:0 0 16px; font-size:24px; line-height:32px;">Thanks, {{first_name}}</h1>
      </td></tr>
    </table>
    <!--[if mso]></td></tr></table><![endif]-->
  </td></tr>
</table>
</body>
</html>
```

- Layout with tables and `role="presentation"`. Classic Outlook ignores `max-width` on `div` and supports padding only on table cells, hence the "ghost table" in `<!--[if mso]>` comments that fixes the width at 600 px there.
- The `PixelsPerInch` block stops classic Outlook from scaling images on high-DPI Windows screens.
- The hidden `div` after `<body>` is the preview text shown in inbox lists.
- Real text with real headings, not one big image. Many clients block images by default.

## 3. CSS rules

| Rule | Why |
| --- | --- |
| Inline every style that matters (`juice` or the sender's inliner) | The Gmail app with non-Google accounts (IMAP, POP, Exchange), and some other clients, remove `<style>` |
| Keep the `<style>` block for media queries and dark mode only | It cannot be inlined |
| Total `<style>` content under 16,384 characters, all in `<head>` | Gmail discards the block that crosses the limit and every later one, and reads styles only from `<head>` |
| No `:is()`, `:where()`, `:not(a, b)` or `(width >= 600px)` in `<style>` | Gmail discards the **whole block** for any of them, and for any syntax error |
| Use `max-width` media queries, lowercase, `screen` or no media type | The forms Gmail accepts |
| No CSS variables, flex, grid, position, `@font-face` you depend on | Unsupported in Gmail, classic Outlook or both |
| Set `width` and `height` attributes on every image, and `style="display:block"` | Classic Outlook uses the attributes; blocks remove gaps under images |
| Absolute `https` URLs for images and links | Relative URLs have no base in an inbox |
| Line height in `px` with `mso-line-height-rule:exactly` on cells | Classic Outlook handles other units oddly |

## 4. Buttons

```html
<table role="presentation" cellpadding="0" cellspacing="0" border="0">
  <tr><td bgcolor="#0f766e" style="border-radius:6px; mso-padding-alt:12px 24px;">
    <a href="https://example.com/orders/1042" style="display:inline-block; padding:12px 24px; font-family:Arial, sans-serif; font-size:16px; line-height:20px; color:#ffffff; text-decoration:none; font-weight:bold;">Track your order</a>
  </td></tr>
</table>
```

The cell's `bgcolor` gives the color in classic Outlook, `mso-padding-alt` the size. The whole area is clickable in other clients; in classic Outlook only the text is, which is acceptable. Rounded corners are ignored there. Button text says what happens: "Track your order", not "Click here".

## 5. Dark mode

Clients do one of three things: nothing, partial inversion of light colors (Outlook apps, Gmail apps), or full inversion. Only some, such as Apple Mail, honor `prefers-color-scheme` in your CSS; check a current support table before relying on it.

- Design so that inversion is survivable: avoid pure black text on pure white, avoid text in images, and give logos a transparent PNG with a light outline or a version on a solid plate.
- Add `@media (prefers-color-scheme: dark)` rules for the clients that support it. For Outlook.com, repeat them with `[data-ogsc]` (text) and `[data-ogsb]` (background) selectors.
- You cannot stop the Gmail apps from changing colors. Check the result rather than fighting it.

## 6. Check it

[scripts/check-email.mjs](scripts/check-email.mjs) runs static checks on the built file: size against Gmail clipping, total `<style>` size and syntax Gmail rejects, missing alt or width, relative URLs, data URIs and layout CSS that classic Outlook ignores.

```bash
node scripts/check-email.mjs dist/order-confirmation.html
```

Then render it for real. Send to test inboxes in Gmail web and app, Apple Mail on iPhone, new Outlook and classic Outlook on Windows, or use a paid preview service if the user has one. Also check: images off, dark mode in each client, 320 px width, the plain-text part, and the longest real data (long names, 20 order lines, an empty optional section). Sizes near the Gmail limit grow with real data; leave room.

## Report

List the clients tested and how (real inbox or preview service), the check script result, known differences such as square buttons in classic Outlook, dark mode behavior per client, and the placeholders the template expects. Sending to real customers, or to a list, needs the user's approval.
