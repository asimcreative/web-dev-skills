---
name: css-animations
description: Adds or fixes UI motion so that it has a purpose, stays smooth on cheap phones and respects reduced-motion settings. Use when an animation stutters, an element should fade or slide in and out, height auto will not animate, exit animations never play, content revealed on scroll stays invisible, or motion makes users feel sick. For transitions between pages or layouts see css-view-transitions.
license: MIT
---

# CSS animations

Motion should tell the user something: where a panel came from, that a tap was received, that work is still going on. If it tells nothing, the best fix is to remove it. After that, most problems are about which property is animated and what happens when motion is off.

## 1. Decide whether to animate

| Purpose | Duration | Easing |
| --- | --- | --- |
| Reply to a tap or hover | 100 to 150 ms | `ease-out` |
| Menu, tooltip, small panel in | 150 to 250 ms | `ease-out` |
| Same thing out | A little shorter than in | `ease-in` |
| Drawer, dialog, large area | 250 to 400 ms | `ease-out` or a gentle curve |
| Waiting | Loop, only after about 300 ms | `linear` |

Never make the user wait for an animation before they can act. Do not animate things used all day in a work tool, such as table rows and keyboard-driven menus.

## 2. Animate the cheap properties

- **Cheap:** `opacity`, `transform`, `translate`, `scale`, `rotate`. The browser can run them away from the main thread.
- **Expensive:** `width`, `height`, `top`, `left`, `margin` (layout every frame), `box-shadow` and large `filter: blur()` (repaint).
- Replace `left` with `translate`. Replace an animated shadow with a second shadow on a pseudo-element whose `opacity` changes.
- Never write `transition: all`. It animates properties you did not think of, and later ones too. List them.
- `will-change` keeps a layer in memory. Add it just before a heavy animation and remove it after, not in the base style.

If it stutters, record in the Performance panel with 4x CPU slowdown. Purple layout blocks on every frame mean the wrong property. A long yellow block means JavaScript is the cause, and no CSS change will help.

## 3. Enter and leave without JavaScript

Elements that change `display` need three parts: `@starting-style` for the entry, `allow-discrete` for the exit, and `overlay` for things in the top layer. The first two work in all major browsers since August 2024. `overlay` is still Chromium only; elsewhere the exit is simply cut short.

```css
[popover] {
  opacity: 0;
  translate: 0 -0.5rem;
  transition: opacity 200ms ease-out, translate 200ms ease-out,
    display 200ms allow-discrete, overlay 200ms allow-discrete;
}
[popover]:popover-open { opacity: 1; translate: 0; }

@starting-style {
  [popover]:popover-open { opacity: 0; translate: 0 -0.5rem; }
}
```

`@starting-style` adds no specificity, so it must come **after** the open rule. Put before it, the entry does not animate and there is no error.

## 4. Height auto

`height: 0` to `height: auto` does not animate by default. `interpolate-size: allow-keywords` fixes it but works only in Chromium as of December 2026. This works everywhere:

```css
.fold { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 250ms ease-out; }
.fold.is-open { grid-template-rows: 1fr; }
.fold > .inner { overflow: hidden; min-height: 0; visibility: hidden; transition: visibility 250ms; }
.fold.is-open > .inner { visibility: visible; }
```

The `visibility` part matters. Without it, links inside the closed panel can still be reached with the Tab key. Keep padding on a child of `.inner`, or the closed panel stays a few pixels tall.

This animates layout, so use it for one panel, not for a long list.

## 5. Scroll effects

Scroll-driven animations reached all major browsers in October 2026. Older ones ignore the timeline and would play the animation on load, so guard them:

```css
@supports (animation-timeline: view()) {
  @media (prefers-reduced-motion: no-preference) {
    .reveal {
      animation: reveal linear both;
      animation-timeline: view();
      animation-range: entry 0% entry 60%;
    }
  }
}
@keyframes reveal { from { opacity: 0; translate: 0 1.5rem; } }
```

- `animation-timeline` must come after the `animation` shorthand, because the shorthand resets it.
- The base style must be the **visible** state. Libraries that set `opacity: 0` in CSS and wait for a script leave a blank page when the script fails, in print, and in some previews.
- Never put a reveal on the main heading or hero image. It delays the largest paint.
- Do not take over the scroll wheel.

## 6. Reduced motion

Write motion inside `@media (prefers-reduced-motion: no-preference)`, so that calm is the default. For an old codebase add a safety net:

```css
@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

It uses 0.01 ms, not `none`, because scripts may wait for `transitionend` or `animationend`. Reduced does not mean nothing: a short fade is fine, movement and zoom are not. For motion made in JavaScript, check `matchMedia('(prefers-reduced-motion: reduce)').matches` as well.

WCAG 2.2.2 also applies to everyone: anything that moves by itself for more than 5 seconds next to other content needs a way to pause it. WCAG 2.3.1 forbids more than three flashes per second.

## 7. Do not depend on the end event

`transitionend` fires once per property, bubbles up from children, and does not fire if the element is hidden or the transition is cancelled. If cleanup matters, use `Promise.allSettled(el.getAnimations().map((a) => a.finished))`, which also works with no animation at all.

## Report

For each animation give its purpose, property and duration, what the reduced-motion version does, the browsers without support and what they show, and the recording result on a slowed CPU. Say which ones you recommend removing.
