---
name: ui-accessibility-audit
description: Audits a page or flow against WCAG 2.2 AA with automated tools, keyboard, zoom and screen reader checks, then fixes the issues in order of harm. Use when asked for an accessibility audit or a11y review, before a launch or a public sector tender, after a complaint from a user, when axe or Lighthouse reports errors, or when someone asks whether a site is accessible or compliant. For only headings and landmarks see html-semantic-structure.
license: MIT
---

# UI accessibility audit

Automated tools find roughly a third of real problems and say nothing about whether a task can be completed. An audit that is only a Lighthouse score misses the blockers: a modal you cannot leave, a checkout button that needs a mouse. Audit tasks, not pages, and rank by harm.

## 1. Agree the scope

- The standard: WCAG 2.2 level AA unless a law or contract says otherwise. Ask which country and sector, since some laws point to their own standard.
- The key tasks, such as sign up, search, buy, pay, contact. Three to six tasks usually cover the important templates.
- The browsers and assistive technology to test. A reasonable minimum: NVDA with Chrome or Firefox on Windows, VoiceOver with Safari on iPhone.
- Whether you may change code, or only report. Fixes to shared components affect every page.

## 2. Automated pass

```bash
npx @axe-core/cli https://example.com/checkout --exit
npx lighthouse https://example.com/checkout --only-categories=accessibility --output=json --output-path=./a11y.json --chrome-flags="--headless"
```

- Run it on every template in scope, in each state: menus open, errors shown, dialog open, logged in.
- Treat every result as "check this". Contrast on images, text over gradients and hidden elements produce both false alarms and misses.
- For apps behind a login, run axe from the end-to-end tests (Playwright has `@axe-core/playwright`) so states are covered.

## 3. Manual checks per task

**Keyboard only.** Unplug the mouse.
- Every action reachable with Tab, in a logical order; Enter and Space activate; Escape closes.
- Focus is always visible. WCAG 2.2 also requires that a sticky header or cookie bar does not cover the focused element (2.4.11).
- No trap: you can leave every widget, embedded map and iframe.
- After a dialog closes or an item is deleted, focus goes somewhere sensible, not to the top of the page.

**Zoom and reflow.** 200% text zoom, and a 1280 px window at 400%, which equals 320 px width. Nothing cut off, no two-way scrolling, except data tables and maps. Apply the text spacing test from WCAG 1.4.12.

**Screen reader.**
- Page title and `h1` say where you are. Headings and landmarks lists make sense.
- Every control announces name, role and state: "Menu, button, collapsed".
- Form fields announce label, hint, required and error. Errors after submit are announced.
- Changes that appear without a page load (added to cart, saved, results updated) are announced through a live region.
- Images: decorative ones silent, informative ones described.

**Visual.**
- Contrast 4.5:1 for text, 3:1 for large text, icons, field borders and focus indicators, in every theme.
- Information not by color alone: errors, required fields, chart series, links inside text.
- Targets at least 24 by 24 px, or spaced apart (2.5.8).
- Motion: autoplaying content can be paused; reduced-motion setting respected.

**Other WCAG 2.2 items.** Dragging has a single-pointer alternative (2.5.7). Help links appear in the same place on each page (3.2.6). Information already entered is not asked again in the same process (3.3.7). Login does not depend on memory tests or block paste and password managers (3.3.8).

## 4. Rank the findings

| Severity | Meaning | Example |
| --- | --- | --- |
| Blocker | A task cannot be completed by some users | Pay button not reachable by keyboard; captcha with no alternative |
| Serious | Completed only with great effort or by guessing | Unlabeled form fields; errors not announced |
| Moderate | Confusing or slow | Skipped heading levels; vague link text |
| Minor | Polish | Redundant alt text |

For each finding record: page and task, the WCAG criterion number, how to reproduce, who is affected, the fix, and whether it lives in a shared component. Fix shared components first; one fix often closes dozens of findings.

## 5. Common fixes

| Finding | Fix |
| --- | --- |
| Clickable `div` | `<button type="button">` |
| Icon button without name | Visible text, or `aria-label` on the button |
| Custom modal | `<dialog>` with `showModal()`; see html-native-dialogs |
| Placeholder as label | Visible `<label>`; see html-accessible-forms |
| Focus outline removed | `:focus-visible` style with 3:1 contrast |
| Status message not announced | Existing element with `role="status"`, text changed when the event happens |
| Low contrast brand color | Darker shade for text uses; tokens in css-design-tokens |
| Carousel autoplay | Pause button, or no autoplay |

Do not add an accessibility overlay widget. They do not fix the code underneath and often interfere with screen readers.

## 6. Retest

After fixes, repeat the manual checks for the affected tasks and rerun the automated tools. Add axe to CI for the key pages so regressions fail the build, but keep the manual tests in the release checklist.

## Report

Give the scope, tools and assistive technology used, findings grouped by severity with criterion, location and fix, what was fixed and retested, and what remains. Do not call the site "compliant" or "fully accessible". State what was tested and the result. Public statements or legal declarations need the user's decision.
