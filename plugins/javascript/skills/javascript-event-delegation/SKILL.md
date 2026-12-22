---
name: javascript-event-delegation
description: Fixes and designs event handling in the browser, including delegation, bubbling, duplicate handlers and listeners that are never removed. Use when clicks do not work on elements added by AJAX, when a handler fires twice or keeps firing after a component is gone, when removeEventListener has no effect, when focus or load events do not bubble, or when scroll and touch listeners make a page slow.
license: MIT
---

# Event delegation and listeners

One listener on a stable parent replaces hundreds on children and keeps working for content added later. It goes wrong in two places: events that do not bubble, and listeners that pile up because setup runs again.

## 1. Delegate correctly

```js
function on(root, type, selector, handler, options) {
  const listener = (event) => {
    const start = event.target instanceof Element ? event.target : event.target.parentElement;
    const match = start?.closest(selector);
    if (match && root.contains(match)) handler(event, match);
  };
  root.addEventListener(type, listener, options);
}

const page = new AbortController();
on(document.querySelector('#cart'), 'click', 'button[data-remove]', (event, button) => {
  button.closest('li')?.remove();
}, { signal: page.signal });
```

- Use `closest`, not `event.target.matches`. A click on an icon inside the button has the icon as target.
- Check `root.contains(match)`. `closest` also walks above the root.
- Attach to the nearest stable container, not always to `document`. If something in between calls `stopPropagation`, a document listener never sees the event.
- `event.currentTarget` is the root in delegated code, and it becomes `null` after the first `await`. Save what you need before awaiting.
- `preventDefault()` must run before any `await`. Later it does nothing.

## 2. Events that do not bubble

| Event | Use instead |
| --- | --- |
| `focus`, `blur` | `focusin`, `focusout` |
| `mouseenter`, `mouseleave` | `pointerover`, `pointerout` with a `relatedTarget` check |
| `load`, `error` on images and scripts | Listen on the parent with `{ capture: true }` |
| `toggle` on `<details>`, `close` on `<dialog>` | `{ capture: true }` on the parent |
| `play`, `pause`, `ended` | `{ capture: true }` on the parent |
| `invalid` | `{ capture: true }` on the form |
| `scroll` on an inner element | `{ capture: true }`, or a direct listener |

Capture works because the capture phase runs for every event, bubbling or not.

A click on a `disabled` form control does not fire a click handler. If you must explain why a button is off, use `aria-disabled="true"` and block the action in the handler.

Inside shadow DOM, a listener outside sees the host as `event.target`. Use `event.composedPath()[0]` for the real one. Custom events cross the boundary only with `composed: true`.

## 3. Handler runs twice

Find the reason before adding a flag:

1. In DevTools, select the element and run `getEventListeners($0)`. Check its parents too.
2. Count setup calls with `console.trace('init')`. Common reasons: init on both `DOMContentLoaded` and an AJAX callback, the script included twice, or a re-render that binds again.
3. Check for a click on a `<label>`. It fires a second click on its input, and both bubble to the parent. Listen to `change` for checkboxes and radios.
4. Check for `touchend` plus `click` for the same tap. Use `click`, or pointer events, but not both.

The same function reference with the same `capture` value is only added once. A new arrow function each time is always a new listener.

## 4. Remove listeners reliably

`removeEventListener` needs the same function and the same `capture` value. These lines remove nothing:

```js
el.addEventListener('click', () => save());
el.removeEventListener('click', () => save());

window.addEventListener('resize', this.onResize.bind(this));
window.removeEventListener('resize', this.onResize.bind(this));
```

Give the owner one `AbortController` instead and pass its signal everywhere:

```js
function mount(panel) {
  const controller = new AbortController();
  const { signal } = controller;
  panel.addEventListener('click', onClick, { signal });
  window.addEventListener('resize', onResize, { signal });
  document.addEventListener('keydown', onKey, { signal });
  return () => controller.abort();
}
```

Listeners on the element itself go away with the element. Listeners on `window`, `document`, a `matchMedia` list, a socket or a store do not. They keep the whole component in memory, so those are the ones to audit.

## 5. Keep input smooth

- `wheel`, `touchstart` and `touchmove` listeners that never call `preventDefault` should use `{ passive: true }`. Browsers already treat them as passive on `window`, `document` and `body`, so `preventDefault` there needs `{ passive: false }`.
- Prefer CSS `touch-action` and `overscroll-behavior` over cancelling touch events.
- Replace scroll math with `IntersectionObserver`, and window resize math with `ResizeObserver`.
- For work that must follow scroll, store the value in the handler and paint once per `requestAnimationFrame`.

## 6. Small traps

- `return false` cancels the default action only in jQuery handlers and in `onclick` attributes. In `addEventListener` it does nothing.
- During text composition (Japanese, Chinese and some Urdu keyboards), Enter confirms the text. Ignore keydown while `event.isComposing` is true.
- `form.submit()` fires no `submit` event and skips validation. Use `form.requestSubmit()`.
- An element removed during `pointerdown` never gets `click`.
- `dispatchEvent` runs handlers synchronously, and errors in them do not reach your `try/catch`.

## 7. Prove it

- Add an item after load and use it.
- Open and close the component twenty times, then compare the count from `getEventListeners(window)`.
- Click an icon inside the button, not only its edge.
- Repeat with keyboard and with touch emulation.

## Report

State which listeners moved to a parent, which are now removed and when, the cause of the duplicate or missing event, and the before and after listener count. List events you left as direct listeners and why.
