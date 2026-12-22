---
name: urdu-rtl-interface
description: Turns an English web app or site into a complete Urdu right-to-left version, covering direction, language switch, mirrored icons, numbers, forms, plurals and tests. Use when adding Urdu to a product, when only some parts flip after dir="rtl", when phone numbers and prices appear reversed, when arrows and sliders point the wrong way, or when Urdu strings overflow. For CSS logical properties alone use css-rtl-support, for fonts use urdu-web-typography.
license: MIT
---

# Urdu RTL interface

`dir="rtl"` flips about most of a page. The rest is what users notice: a phone number with the plus at the end, a "next" arrow that points back, a menu that opens off the screen. Work through the parts in order.

## 1. Agree the scope

- Which screens: public site, checkout, account, admin, emails, PDF, notifications? A half-Urdu checkout is worse than an English one.
- Who writes and approves the Urdu? Machine output needs a native reader, above all for payment, legal and error text.
- Urdu digits (۱۲۳) or Latin digits (123)? Latin is usual for prices, phones and codes. Keep one choice per context.
- How does the user switch language, and where is the choice saved?

## 2. Language and direction at the root

```html
<html lang="ur" dir="rtl">
```

- Set both on the server. When JavaScript sets it later, the page jumps.
- Do not use CSS `direction` for this. The attribute also informs forms, screen readers and the browser.
- Give Urdu its own URL (`/ur/...`) with `hreflang="ur"` and a return link. A cookie alone hides the Urdu pages from search engines and breaks shared links. `ur-PK` is only useful when you also have Urdu for another country.
- The switch shows each language in its own script: `اردو` and `English`. No flags.
- Return the user to the same page, and keep the cart and form.

## 3. Replace the physical CSS

```bash
grep -rnE "(margin|padding|border)-(left|right)|[^-]\b(left|right):|text-align: *(left|right)|float: *(left|right)|translateX|border-(top|bottom)-(left|right)-radius" --include=*.css --include=*.scss src
grep -rnE "\b(ml|mr|pl|pr|left|right|rounded-l|rounded-r|border-l|border-r)-|text-(left|right)|space-x-" --include=*.blade.php --include=*.jsx --include=*.tsx --include=*.vue --include=*.html .
```

Change them to logical ones (`margin-inline-start`, `inset-inline-end`, `text-align: start`, and in Tailwind `ms-`, `pe-`, `start-`, `rounded-s-`). Three places have no logical version and need a rule:

```css
.drawer { transform: translateX(-100%); }
[dir="rtl"] .drawer { transform: translateX(100%); }
[dir="rtl"] .icon-directional { transform: scaleX(-1); }
[dir="rtl"] .hero { background-position: right 20% center; }
```

Do not run a tool that flips the whole CSS file **and** use logical properties. Things flip twice and look right in the wrong language only.

## 4. What to mirror

| Mirror | Do not mirror |
| --- | --- |
| Back and next arrows, chevrons, breadcrumbs | Logos, brand marks |
| Progress bars, steppers, carousels | Play, pause and media timelines |
| Send, reply, undo, indent, list icons | Clock, checkmark, search glass, camera |
| Drawer and toast side | Phone keypad, credit card art |
| Sort order of columns, first column at the right | Charts with a time axis: decide once, and usually leave them left to right |

Carousels and drag gestures need `rtl: true` or the like in the library. `scrollLeft` is 0 at the start and **negative** after scrolling in RTL. Use `scrollBy` with a sign or `scrollIntoView`, and never compare with `> 0`. Arrow keys in tabs and menus follow the visual direction: Left moves to the next item.

## 5. Keep left-to-right things left to right

```html
<input type="tel" name="mobile" dir="ltr" class="field">
<p>رابطہ: <bdi dir="ltr">+92 300 1234567</bdi></p>
<p>آرڈر <bdi dir="ltr">#PK-1042-A</bdi> روانہ ہو گیا ہے۔</p>
```

Phones, emails, URLs, IBAN, CNIC, order codes, file names, code samples, versions, times and ranges (`10:00 - 14:00`) all need isolation. Align such inputs with `text-align: end` if the design wants the text on the right.

Text fields for names and comments use `dir="auto"`. Direction is then taken from the first strong letter, so both scripts work.

In JavaScript or PHP strings, wrap values in isolates and not in the old marks: `⁨${name}⁩`. Remove them again before saving or comparing.

## 6. Strings

- Never build a sentence from pieces. Verb and gender come at the end in Urdu, so `count + " items in " + cart` cannot be translated. Use full sentences with named placeholders.
- `Intl.PluralRules('ur')` has `one` and `other`. Provide both: `1 آئٹم` and `5 آئٹمز`.
- Address people with `آپ` forms. Buttons as polite commands, one style on the whole site: `محفوظ کریں`, `منسوخ کریں`, `آگے بڑھیں`.
- Keep words people already know: پاس ورڈ, ای میل, آرڈر, لاگ اِن. Rare "pure" words confuse users.
- Use Urdu punctuation: `۔` `،` `؟`. The colon stays.
- Use Urdu letters ی and ک, not Arabic ي and ك. They look alike and break search.
- Missing strings: log them, and fall back to English for the whole component, not for single words.

Urdu lines can be longer or taller than English. Test the real text, let buttons grow, and avoid fixed widths.

## 7. Dates, numbers, sorting

- `Intl.DateTimeFormat('ur-PK')` gives Urdu month names. Say `numberingSystem: 'latn'` or `'arabext'` explicitly so the result does not depend on the browser.
- `ur-PK` groups numbers in thousands, not in lakh. See pakistan-pkr-formatting.
- Accept Urdu and Latin digits in every numeric field and convert on the server.
- Sort lists with `new Intl.Collator('ur')`, not by code point.

## 8. Third-party parts

Check each one: date picker, rich text editor, select box, data table, map, chart, captcha, payment page, cookie bar, chat bubble. For each: has it an RTL option, does it inherit direction, where does its popup open? Popups placed with `left` from JavaScript are the usual fault. List the ones that cannot do RTL and wrap them in `dir="ltr"` on purpose.

## 9. Test

1. A script opens every route in both languages at 360 px and 1280 px and checks for sideways scroll and inputs that are not isolated:

```js
const { documentElement: root } = document;
const sideways = root.scrollWidth > root.clientWidth;
const loosePhones = [...document.querySelectorAll('input[type="tel"], input[type="email"], input[type="url"]')]
  .filter((el) => getComputedStyle(el).direction !== 'ltr').map((el) => el.name);
console.log({ sideways, loosePhones, lang: root.lang, dir: root.dir });
```

2. Complete the main task (order, signup) with the keyboard only. Focus must move from right to left.
3. A screen reader pronounces Urdu only when `lang` is right. Check the English parts too.
4. Type Urdu in the search, name and address fields, save, reload, export.
5. Look at the English version again. RTL work often breaks it.
6. An Urdu reader uses the site for ten minutes and says aloud what sounds odd.

## Report

Give the screens done and not done, digits and wording choices, who approved the Urdu, third-party parts without RTL, before and after screenshots in both languages, and untranslated strings. Ask before publishing Urdu legal, price or medical text that no qualified person has read.
