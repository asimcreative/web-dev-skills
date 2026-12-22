---
name: html-accessible-forms
description: Builds and repairs web forms with real labels, hints, error messages, autofill and keyboard support, so they work with screen readers, password managers and phones. Use when a form shows errors only in red, placeholders are used as labels, autofill fills the wrong fields, the wrong phone keyboard appears, validation fires while typing, errors are not announced, or a checkout or signup form loses users. For Pakistani address fields see pakistan-address-forms.
license: MIT
---

# HTML accessible forms

Forms usually fail in the moments between typing: the hint disappears, the error appears somewhere the user is not looking, autofill puts a city in the street field. Get the markup right first; most of the behavior then comes free from the browser.

## 1. Every field

```html
<div class="field">
  <label for="phone">Mobile number</label>
  <p id="phone-hint" class="hint">We send the delivery code here. Example: 0300 1234567</p>
  <input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel"
         required aria-describedby="phone-hint phone-error" aria-invalid="false">
  <p id="phone-error" class="error" hidden></p>
</div>
```

- A visible `<label>` tied with `for`. A placeholder is not a label: it disappears, often has poor contrast, and is not reliably announced.
- Hints and errors linked with `aria-describedby`. Listing the error ID while it is empty is fine; it is read when it has text.
- Mark required fields in text ("required"), or mark the optional ones if most are required, and say which convention at the top. An asterisk alone needs an explanation.
- Group radios and checkboxes in `<fieldset>` with a `<legend>`, which holds the question.
- Do not disable the submit button until the form is valid. Users cannot tell what is missing, and screen readers may skip the button.

## 2. Autofill and keyboards

| Field | `type` | `autocomplete` | Notes |
| --- | --- | --- | --- |
| Full name | `text` | `name` | One field unless the business really needs parts |
| Email | `email` | `email` | Add `spellcheck="false"` |
| Phone | `tel` | `tel` | Never `type="number"` |
| Street address | `text` | `address-line1`, `address-line2` | Or `street-address` on a textarea |
| City | `text` | `address-level2` | |
| Postcode | `text` | `postal-code` | `inputmode="numeric"` only where codes are digits |
| New password | `password` | `new-password` | Allow paste and long values |
| Login password | `password` | `current-password` | |
| One-time code | `text` | `one-time-code` | `inputmode="numeric"`, never split into six inputs without paste support |
| Card number | `text` | `cc-number` | `inputmode="numeric"` |

`type="number"` is for quantities only. It drops leading zeros, accepts `e`, changes value when the user scrolls over it, and shows spinners. Codes, card numbers and IDs are text with `inputmode="numeric"`.

WCAG 2.2 adds two rules here: do not ask again for information the user already gave in the same process (3.3.7), and do not block paste or password managers on login, because a puzzle or memory test is not allowed as the only way in (3.3.8).

## 3. When to validate

- Validate a field when the user **leaves** it, and the whole form on submit. Never on every key press: "Invalid email" after one letter is noise.
- Once a field has shown an error, re-check it while typing, so the error clears as soon as it is fixed.
- For CSS-only styling, `:user-invalid` matches only after the user has interacted. It has been widely available since May 2026. `:invalid` matches on page load and paints empty required fields red.
- Always validate again on the server. Browser checks are a convenience.

## 4. Showing errors

On submit with errors:

1. Write each message next to its field and set `aria-invalid="true"`.
2. Show a summary at the top of the form with a heading such as "2 problems need fixing" and a link to each field.
3. Move focus to the summary heading (give it `tabindex="-1"`). Screen readers then read it, and keyboard users start from the list.

```js
function showErrors(form, errors) { // errors: { fieldName: 'message' }
  const summary = form.querySelector('.error-summary');
  const list = summary.querySelector('ul');
  list.replaceChildren();
  for (const [name, message] of Object.entries(errors)) {
    const input = form.elements[name];
    const out = document.getElementById(`${input.id}-error`);
    out.textContent = message;
    out.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    const link = Object.assign(document.createElement('a'), { href: `#${input.id}`, textContent: message });
    const item = document.createElement('li');
    item.append(link);
    list.append(item);
  }
  summary.hidden = false;
  summary.querySelector('h2').focus();
}
```

Use `textContent`, not `innerHTML`, for messages; they may contain the user's input.

Good messages say what to do: "Enter a mobile number, like 0300 1234567", not "Invalid input". Do not clear what the user typed. Keep errors in text and an icon, not color alone, and with 4.5:1 contrast.

If you use the browser's own bubbles instead, `setCustomValidity()` sets the text. It must be reset to `''` when the value becomes valid, or the field stays invalid forever. Most projects turn bubbles off with `novalidate` on the form and use the pattern above, because bubbles disappear and cannot be styled.

## 5. Layout details

- One column. Fields side by side are skipped and misread, except short related pairs such as expiry month and year.
- Labels above fields survive translation and zoom better than labels beside them.
- Input font size at least 16 px, or iPhones zoom in on focus.
- Touch targets for radios and checkboxes: make the whole label clickable and at least 24 px tall.
- `field-sizing: content` lets a textarea grow with its text. It is newly available since June 2026; older browsers keep a fixed size, which is fine.
- Custom selects and comboboxes are hard to get right. Use the native `<select>` unless search is truly needed, and then use a tested library.

## 6. Prove it

1. Fill the form with the keyboard only, including dates and selects.
2. Let the browser and a password manager autofill it. Every field must land in the right place.
3. Submit empty, then with one error, with a screen reader on (NVDA with Firefox or Chrome, VoiceOver with Safari). The summary must be read and each field must announce its label, hint, required state and error.
4. Zoom to 200% and test at 320 px width.
5. Paste into every field, including passwords and codes.

## Report

List the fields with their `type`, `autocomplete` and validation rule, how errors are shown and announced, what was removed (placeholder labels, disabled submit, number inputs), and the assistive technology actually tested. Say clearly if no screen reader was available.
