---
name: javascript-dom-components
description: Builds small interactive components such as tabs, accordions, counters, copy buttons and filters in plain JavaScript without a framework. Use when adding behavior to server-rendered pages in WordPress, Laravel Blade, Shopify or static HTML, when a widget breaks on content loaded later, when init code runs twice, when two copies on one page conflict, or when choosing between a custom element and a plain module.
license: MIT
---

# DOM components without a framework

The usual failure is a script that works for one element that exists at page load. The second copy, or one added later by AJAX, a block editor or a page builder, does nothing or responds twice. Design for many instances and late arrival from the start.

## 1. Check that script is needed

Prefer the platform first, because it brings keyboard support and focus handling:

| Need | Use |
| --- | --- |
| Expand and collapse, one open at a time | `<details name="faq">` |
| Modal | `<dialog>` with `showModal()` |
| Menu, tooltip or popover | `popover` attribute with `popovertarget` |
| Carousel or snap list | CSS scroll snap, script only for buttons |
| Tabs, sortable table, live filter | Script on top of working HTML |

## 2. Pick the shape

| Situation | Shape |
| --- | --- |
| Markup is added or removed after load by code you do not control | Custom element. The browser starts and stops it |
| One bundle you control, static pages | Plain module with an explicit `init(root)` |
| Must be isolated from the host page's CSS, such as an embed | Custom element with shadow DOM |
| Shared state across many parts, routing, complex forms | A framework. Say so instead of growing your own |

Do not use shadow DOM by default in a theme. Site styles, form submission and `aria-labelledby` across the boundary all need extra work.

## 3. A custom element that survives real pages

The HTML must be useful before the script runs. The element only adds behavior:

```js
class CopyField extends HTMLElement {
  #controller;

  connectedCallback() {
    if (this.#controller) return;
    this.#controller = new AbortController();
    this.addEventListener('click', this.#onClick, { signal: this.#controller.signal });
  }

  disconnectedCallback() {
    this.#controller?.abort();
    this.#controller = undefined;
  }

  #onClick = async (event) => {
    const button = event.target.closest('button[data-copy]');
    if (!button || !this.contains(button)) return;
    const text = this.querySelector('[data-value]')?.textContent.trim() ?? '';
    const status = this.querySelector('[role="status"]');
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      // Clipboard needs HTTPS, focus and permission.
    }
    if (status) status.textContent = copied ? 'Copied' : 'Press Ctrl+C to copy';
    if (copied) this.dispatchEvent(new CustomEvent('copy-field:copied', { bubbles: true, detail: { text } }));
  };
}

if (!customElements.get('copy-field')) customElements.define('copy-field', CopyField);
```

Details that matter:

- **Moving an element disconnects and connects it again.** Setup and teardown must be able to run many times.
- **Do not read children in the constructor.** They may not be parsed yet, and `document.createElement` fails if the constructor adds attributes or children. Load the script with `type="module"` or `defer`, so children exist in `connectedCallback`.
- **`define` throws on a second call with the same name.** Themes and plugins often load a file twice, so guard it.
- **Unknown elements are `display: inline`.** Set `copy-field { display: block; }`.

## 4. A plain module that can run twice

```js
const ready = new WeakSet();

export function initTabs(root = document) {
  for (const el of root.querySelectorAll('[data-tabs]')) {
    if (ready.has(el)) continue;
    ready.add(el);
    setup(el);
  }
}
```

Call `initTabs()` once, then call `initTabs(container)` after inserting HTML. If you do not control the insertion, listen for the platform's own event first: `shopify:section:load` in the theme editor, or the page builder's "element ready" hook. Use a `MutationObserver` only when there is no such event.

## 5. State, ids and output

- Query inside the component (`this.querySelector`), never `document.querySelector`. That is the usual reason the second copy controls the first.
- Ids must be unique on the page, because `aria-controls` and `label for` depend on them. Generate them per instance.
- Keep state in one place: an attribute such as `aria-expanded` that CSS also reads, or a private field. Not both.
- Read options from `data-` attributes, parse and validate them, and give defaults.
- Insert text with `textContent`. If HTML from data is required, build nodes or sanitize it. Template strings into `innerHTML` are how small widgets create XSS.
- Talk to other components with bubbling `CustomEvent`s that carry a prefix, not with global functions.

## 6. Accessibility you must add yourself

- Use a real `<button type="button">`. Without the type, a button inside a form submits it.
- Tabs need `role="tablist"`, arrow keys and one tab stop. If that is too much for the job, use links or `<details>`.
- Announce changes in a `role="status"` element that exists before the text changes.
- When you remove the focused element, move focus to a sensible place.

## 7. Check it

1. Put two copies on one page and use both.
2. Insert a third copy from the console, then use it.
3. Run the init code twice and count how often one click acts.
4. Remove a copy, then check that no timer, observer or window listener is left.
5. Turn off JavaScript. The content must still be readable.
6. Use it with the keyboard only.

## Report

Give the files, the HTML that an editor must write, the options and events, what works without script, and the results of the six checks. Mention any browser feature that is too new for the user's audience.
