---
name: html-native-dialogs
description: Builds modals, confirm boxes, drawers, menus and toggletips with the native dialog element and the popover attribute instead of heavy scripts, with correct focus, closing and animation. Use when replacing a jQuery or Bootstrap modal, a modal does not trap focus or close with Escape, the page scrolls behind a dialog, z-index fights hide a menu, focus is lost after closing, or someone asks about showModal, popover, commandfor or closedby.
license: MIT
---

# HTML native dialogs

Most custom modals get the hard parts wrong: background content stays clickable for screen readers, Escape does nothing, focus lands at the top of the page after closing. `<dialog>` with `showModal()` does all of that natively. The mistakes left are opening it the wrong way and closing it in ways users do not expect.

## 1. Choose the element

| Need | Use |
| --- | --- |
| Must answer before continuing (confirm, form, image viewer) | `<dialog>` with `showModal()` |
| Panel the user can ignore (menu, toggletip, picker) | `popover="auto"` |
| Stays until closed by code (toast, status) | `popover="manual"` |
| Small hint that must not close other popovers | `popover="hint"`, new in December 2026; fall back to `manual` |
| Simple show and hide inside the page | `<details>` |

Modal dialogs and popovers both go into the **top layer**, above every `z-index`, unaffected by `overflow` or `transform` on ancestors.

## 2. A modal dialog

```html
<button type="button" command="show-modal" commandfor="delete-dialog">Delete order</button>

<dialog id="delete-dialog" aria-labelledby="delete-title" closedby="any">
  <form method="dialog">
    <h2 id="delete-title">Delete order 1042?</h2>
    <p>This cannot be undone.</p>
    <button value="cancel" autofocus>Cancel</button>
    <button value="confirm">Delete</button>
  </form>
</dialog>
```

```js
const dialog = document.getElementById('delete-dialog');
dialog.addEventListener('close', () => {
  if (dialog.returnValue === 'confirm') deleteOrder(1042);
  dialog.returnValue = '';
});
```

- Open with `showModal()` or `command="show-modal"`. The `open` attribute or `show()` gives a **non-modal** dialog: no inert background, no Escape, no backdrop.
- `method="dialog"` closes the dialog and sets `returnValue` to the button's `value`. Nothing is sent to the server.
- Put `autofocus` on the safest action. Without it, focus goes to the first focusable element, which for a destructive action may be "Delete". For long content, put `autofocus` on the `<dialog>` element itself so reading starts at the top. Never give the dialog a `tabindex`.
- Focus returns to the opening button on close. Do not remove that button from the page while the dialog is open.
- Name the dialog with `aria-labelledby`. Do not add `role="dialog"` or `aria-modal`; the element and `showModal()` provide them.

## 3. Support levels, December 2026

| Feature | Status | Fallback |
| --- | --- | --- |
| `<dialog>`, `showModal()`, `::backdrop` | Widely available | none needed |
| `command` and `commandfor` | Newly available since December 2025 | A click handler calling `showModal()` |
| `closedby="any"` (close on backdrop click) | Newly available since December 2026, Safari 27.3 | Script below |
| `requestClose()` (fires `cancel`, can be stopped) | Chrome 134, Firefox 139, Safari 18.4 | `close()` |

Backdrop click for older browsers. The check compares coordinates, because a click on padding inside the dialog also has the dialog as target:

```js
dialog.addEventListener('click', (e) => {
  if (dialog.closedBy === 'any') return; // native support
  const r = dialog.getBoundingClientRect();
  const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  if (!inside && e.detail > 0) dialog.close('dismiss');
});
```

`e.detail > 0` skips clicks made by the keyboard on a button, which report position 0,0. Do not use backdrop click for forms with typed data. Users lose their input by accident; use `closedby="closerequest"` there.

## 4. Closing rules

- Escape fires `cancel`, then `close`. To protect unsaved data, call `preventDefault()` in `cancel` and ask. Browsers limit this to protect users, so a repeated Escape may still close; do not treat it as a lock.
- Always offer a visible close button. Not everyone has Escape.
- After closing, clear sensitive fields and reset `returnValue` yourself. Reopening shows the old state otherwise.

## 5. Scrolling and layout

```css
dialog { max-inline-size: min(36rem, 100% - 2rem); max-block-size: min(80dvh, 100% - 2rem); padding: 1.5rem; border: 0; border-radius: 0.75rem; }
dialog::backdrop { background: rgb(0 0 0 / 0.5); }
html:has(dialog:modal) { overflow: hidden; scrollbar-gutter: stable; }
```

- The page behind still scrolls with a wheel or touch. The `:has()` rule stops it; `scrollbar-gutter` stops the page from shifting when the scrollbar disappears.
- Long content scrolls inside the dialog. Keep the action buttons in a footer that stays visible.
- Tailwind 4's Preflight removes the default centering margin. Add `margin: auto` if the dialog sticks to the top left.
- A drawer is a dialog with `margin-inline-end: 0; block-size: 100dvh; max-block-size: none`.

Animation: use `@starting-style` and `allow-discrete` as in css-animations. Exit animations need the `overlay` property, which only Chromium supports; other browsers close without the animation, which is fine.

## 6. Popovers for menus

```html
<button type="button" popovertarget="account-menu">Account</button>
<div id="account-menu" popover>
  <a href="/orders">Orders</a>
  <a href="/settings">Settings</a>
</div>
```

- `popover="auto"` closes on outside click, Escape, and when another auto popover opens. The invoking button gets its expanded state exposed by the browser.
- A popover does not trap focus and the page stays usable. That is right for menus and wrong for anything that needs an answer.
- Position it next to its button with anchor positioning where supported (newly available since December 2026), with an `@supports` fallback; see css-modern-features. Without either, it is centered in the viewport.
- A navigation list in a popover is a list of links, not an ARIA `menu`. Do not add `role="menu"` unless you also build arrow-key handling.

## 7. Prove it

Keyboard only: open, Tab cycles inside, Escape closes, focus returns to the button. Screen reader: the dialog title is read on open, and content behind is not reachable. Touch: the page behind does not scroll, the close button is easy to hit. Then test a long dialog at 320 px width and 200% zoom, and backdrop click in a browser without `closedby`.

## Report

List each dialog or popover, its type and why, how it opens and closes, where focus goes, the fallbacks for newer features, and any library code removed. Removing a library that other pages still use needs a search of every template first.
