---
name: javascript-form-validation
description: Adds browser form checks that match the server's rules, show clear messages and never block valid users. Use when a form passes in the browser but fails on the server with 422, when setCustomValidity keeps a field invalid forever, when a pattern attribute is ignored, when a number field returns an empty value, when server errors must appear next to fields, or when a form is submitted twice. For React forms use react-forms.
license: MIT
---

# Form validation that matches the server

The server decides. Browser checks only save the user a round trip. The two real failures are a browser rule stricter than the server, which loses good customers silently, and a server error that never reaches the field.

## 1. Start from the server rules

Open the server validation and write a table before any code:

| Field | Server rule | HTML | Extra script |
| --- | --- | --- | --- |
| email | required, email, max 255 | `type="email" required maxlength="255"` | none |
| quantity | integer 1 to 99 | `type="number" min="1" max="99" step="1"` | none |
| end | after start | `type="date"` | compare the two |
| coupon | must exist | none | leave to the server |

If a rule needs the database, do not copy it. If the server has no rule for something the browser checks, that is a security bug on the server. Fix it there first.

## 2. Use the browser's engine

It gives you validity states, `:user-invalid` styling and focus on the first bad field. Add `novalidate` from script, so the native bubbles remain when JavaScript fails:

```js
const messages = {
  badInput: 'This value is not complete or not valid.',
  valueMissing: 'This field is required.',
  typeMismatch: 'Check the format of this value.',
  tooLong: 'This is too long.',
  tooShort: 'This is too short.',
  rangeUnderflow: 'This is too low.',
  rangeOverflow: 'This is too high.',
  stepMismatch: 'Enter a whole number.',
  patternMismatch: 'Check the format of this value.',
};

function show(field, text) {
  const box = document.getElementById(`${field.id}-error`);
  if (box) box.textContent = text;
  if (text) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
}

function check(field) {
  const kind = Object.keys(messages).find((key) => field.validity[key]);
  const text = field.validity.valid ? '' : field.validity.customError ? field.validationMessage : (field.dataset[kind] ?? messages[kind] ?? field.validationMessage);
  show(field, text);
  return !text;
}
```

`badInput` comes first on purpose: text in a required number field sets both `badInput` and `valueMissing`, and "required" would confuse the user.

Each field needs `aria-describedby="email-error"` and an empty element with that id in the HTML. Allow wording per field through `data-value-missing` and similar attributes.

**When to show errors:** after the user leaves a changed field, and on submit. While typing, only remove an error that is already visible. An error on the first keystroke is noise.

## 3. Rules between fields

```js
function checkDates(form) {
  const { start, end } = form.elements;
  const wrong = start.value && end.value && end.value <= start.value;
  end.setCustomValidity(wrong ? 'End date must be after the start date.' : '');
}
```

`setCustomValidity` stays until you set it to an empty string. Run this on `input` of both fields and before every submit check, or the form can never be sent again.

## 4. Submit and server errors

```js
function wire(form) {
  form.noValidate = true;
  let sending = false;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sending) return;
    checkDates(form);
    const bad = [...form.elements].filter((el) => el.willValidate && !check(el));
    if (bad.length) return bad[0].focus();

    sending = true;
    const button = event.submitter;
    button?.setAttribute('aria-disabled', 'true');
    const summary = form.querySelector('[role="alert"]');
    summary.textContent = '';
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body: new FormData(form, button),
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
      });
      if (response.status === 422) {
        const { errors = {} } = await response.json();
        let first;
        for (const [name, list] of Object.entries(errors)) {
          const field = form.elements.namedItem(name);
          if (field instanceof Element && field.id) { show(field, [].concat(list)[0]); first ??= field; }
          else summary.textContent += `${[].concat(list)[0]} `;
        }
        first?.focus();
        return;
      }
      if (!response.ok) throw new Error(`Status ${response.status}`);
      location.assign((await response.json()).next);
    } catch {
      summary.textContent = 'We could not confirm that this was sent. Please check before you try again.';
    } finally {
      sending = false;
      button?.removeAttribute('aria-disabled');
    }
  });
}
```

This follows the `{ errors: { field: [..] } }` shape that Laravel uses. Adapt it to the real one. Every error without a matching field must still appear in the summary, or the user sees nothing happen. Accept `next` only as a same-site path from your own server.

A guard in the page does not stop all double submits. Orders and payments need an idempotency key or a unique rule on the server.

## 5. Where browser and server disagree

- **Length.** `maxlength` counts UTF-16 units, so one emoji can count as two or more. PHP `mb_strlen` counts code points and `strlen` counts bytes. A script that sets a value is not checked for `maxlength` at all.
- **Line breaks.** A textarea is sent with CRLF, so each line break counts as two on the server.
- **Spaces.** Many servers trim, browsers do not. `required` accepts a single space.
- **`pattern`** must match the whole value and is compiled with the `v` flag. An invalid pattern, such as an unescaped `-` next to a class in brackets, is ignored without an error in the page. Check the console.
- **`type="number"`** returns `''` for text it cannot read. Look at `validity.badInput`. Do not use it for phone numbers, card numbers or CNIC, because it drops leading zeros. Use `type="text" inputmode="numeric"`.
- **Email.** The browser accepts `a@b`. The server may not. Do not write your own long expression.
- **`disabled` fields** are neither checked nor sent. `readonly` fields are sent but not checked for `required`.
- **`form.submit()`** skips checks and the `submit` event. Use `form.requestSubmit()`.
- **Hidden steps.** A required field in a hidden wizard step blocks submit with no visible message. Disable the fieldset of steps that do not apply.

## 6. Prove it

Send the same table of good and bad values through the form and directly to the endpoint. Any value the browser blocks and the server accepts is a bug in your script. Then test: keyboard only, a screen reader or the accessibility tree for the error text, slow network with a double click, a 422, a 500, offline, and JavaScript off.

## Report

Give the rule table with mismatches found, the messages, how server errors map to fields, and what stops a double submit. List rules that exist only in the browser as open security issues. Do not submit test data to a live form that emails people or creates orders without approval.
