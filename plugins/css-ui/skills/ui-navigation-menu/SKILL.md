---
name: ui-navigation-menu
description: Builds site navigation that works with keyboard, touch and screen readers on desktop and mobile, including dropdowns, mega menus, a hamburger drawer and the current page marker. Use when a dropdown opens only on hover, the mobile menu cannot be closed or scrolls the page behind it, focus gets lost in the menu, submenus are unreachable on touch, a nav uses role="menu", or a menu needs a redesign. For dialogs in general see html-native-dialogs.
license: MIT
---

# UI navigation menu

Navigation menus break on input methods the builder did not use: hover menus fail on touch, click menus without keyboard handling fail for keyboard users, and app-style ARIA menus confuse screen reader users on a normal website. A site menu is a list of links with a few buttons that show and hide parts of it.

## 1. Decide the structure with the content

- Count the top-level items. More than about seven on desktop means the grouping needs work, not a cleverer menu. Ask the user which pages matter most.
- Top-level items that only open a submenu are **buttons**. Items that go somewhere are **links**. An item that does both (link text plus arrow) needs two separate controls.
- Mega menus are fine for big stores. Each group gets a heading; it is still a set of lists.

## 2. Markup

```html
<nav aria-label="Main">
  <ul class="nav-list" role="list">
    <li><a href="/" aria-current="page">Home</a></li>
    <li class="has-sub">
      <button type="button" aria-expanded="false" aria-controls="sub-products">Products</button>
      <ul id="sub-products" class="sub" role="list" hidden>
        <li><a href="/products/phones">Phones</a></li>
        <li><a href="/products/laptops">Laptops</a></li>
      </ul>
    </li>
    <li><a href="/contact">Contact</a></li>
  </ul>
</nav>
```

- `aria-current="page"` on the link to the current page, and style it with that attribute so the marker and the meaning stay in sync.
- No `role="menu"`, `menubar` or `menuitem`. Those promise application behavior (arrow keys only, Tab leaves the whole menu) that website users do not expect.
- `role="list"` keeps list semantics in Safari after `list-style: none`.

## 3. Disclosure behavior

```js
for (const button of document.querySelectorAll('.has-sub > button')) {
  const sub = document.getElementById(button.getAttribute('aria-controls'));
  const setOpen = (open) => { button.setAttribute('aria-expanded', String(open)); sub.hidden = !open; };
  button.addEventListener('click', () => setOpen(button.getAttribute('aria-expanded') !== 'true'));
  button.parentElement.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') { setOpen(false); button.focus(); }
  });
  button.parentElement.addEventListener('focusout', (e) => {
    if (!button.parentElement.contains(e.relatedTarget)) setOpen(false);
  });
}
```

- Click or Enter opens; Escape closes and returns focus to the button; leaving with Tab closes.
- Close other open submenus when one opens, and close on a click outside.
- Hover may **also** open on desktop, as a convenience, with a short delay before closing so diagonal mouse moves do not shut it. It must never be the only way.
- A `popover` with `popovertarget` gives outside-click and Escape closing for free. It suits one dropdown; for a row of them, the disclosure pattern above is easier to keep consistent.

## 4. Mobile drawer

- Use a `<dialog>` opened with `showModal()` for the drawer. It makes the page behind inert, handles Escape and returns focus to the hamburger button.
- The hamburger button needs a name: visible "Menu" text is best, or `aria-label="Menu"`. Keep `aria-expanded` on it if it is not a dialog trigger.
- Stop the page behind from scrolling (`html:has(dialog:modal) { overflow: hidden; }`), and let the drawer itself scroll for long menus.
- Submenus in the drawer are the same disclosure buttons, stacked as an accordion. Do not slide in a second panel per level; users lose their place.
- Put the close button at the top, at least 44 px, and the most used links first.

## 5. Desktop details

- Position dropdowns below their button; make sure they stay within the viewport at narrow desktop widths and at 200% zoom, where the desktop menu often collides. Switch to the drawer at that point.
- Sticky headers: keep them short, and make them static in short landscape viewports. Check that the focused link is not hidden under the sticky header (WCAG 2.4.11), for example with `scroll-padding-top` on `html`.
- A skip link before the navigation lets keyboard users jump to the main content.
- Search in the header belongs in a `<search>` element with a visible label or button text.

## 6. Prove it

1. Keyboard: Tab through all items; open, use and close each submenu with keys; Escape returns focus; focus is always visible.
2. Touch (real phone): open the drawer, open a submenu, follow a link, go back. Tap outside to close a dropdown on a tablet.
3. Screen reader: the nav is announced with its name, buttons announce collapsed or expanded, the current page is announced as current.
4. 320 px, 200% and 400% zoom on desktop, landscape phone.
5. With JavaScript off: links still work. Server-render the submenu links visible, or give each top level button a real overview page.

## Report

Describe the structure (links, buttons, groups), behavior per input type, breakpoint where the drawer takes over, and test results per device and assistive technology. Removing or regrouping menu items is a content decision for the user.
