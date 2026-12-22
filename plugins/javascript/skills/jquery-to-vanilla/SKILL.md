---
name: jquery-to-vanilla
description: Removes jQuery from a site in small safe steps, replacing selectors, events, AJAX and effects with plain DOM code while keeping behavior the same, or upgrades to jQuery 4 when removal is not worth it. Use when someone wants to drop jQuery, when "$ is not defined" or "$.trim is not a function" appears, when $.ajax becomes fetch and errors or form data change, or when plugins block the removal. For module format changes use javascript-module-migration.
license: MIT
---

# Removing jQuery in small steps

The risky part is not the syntax. jQuery quietly did things the plain DOM does not: it ignored empty selections, rejected failed requests, converted `data-` values and encoded nested objects. A line-by-line rewrite drops those behaviors and nothing complains until a user hits them.

## 1. Measure before deciding

```bash
grep -rnE '\$\(|\$\.|jQuery' --include='*.js' --include='*.php' --include='*.html' --include='*.twig' --include='*.blade.php' . | grep -v node_modules | wc -l
grep -rnoE '\.(ajax|getJSON|post|get|on|off|trigger|data|serialize|animate|fadeIn|slideToggle|each|extend|Deferred|when)\(' --include='*.js' . | grep -v node_modules | sed 's/.*\.//' | sort | uniq -c | sort -rn
```

Then list what depends on jQuery besides your code:

- Plugins: sliders, date pickers, Select2, DataTables, validation plugins, Bootstrap 4 or older JavaScript.
- Inline scripts in templates, CMS content, tag managers and third-party widgets that call `$`.
- The platform: WordPress and some shop systems load their own jQuery. Do not remove it there, only stop using it in your code.

If plugins stay, the download stays. Then the honest choice is often: upgrade to jQuery 4, stop writing new jQuery, and replace plugins one at a time later. Tell the user that.

## 2. Upgrading instead

jQuery 4 removed `$.trim`, `$.isArray`, `$.parseJSON`, `$.type`, `$.isFunction`, `$.now` and other helpers, dropped old browsers, and changed some behaviors (focus event order, no automatic JSONP, no automatic `px` for unknown CSS properties). Load the jQuery Migrate 4 development build in staging, use the site, and fix each `JQMIGRATE` warning in the console. The slim build has no AJAX, effects or Deferred. Check the official upgrade guide for the full list.

## 3. Order of work

1. Pick one file or one feature. Write down how it behaves now, including errors and empty states.
2. Replace it. Both styles can run side by side, so the site works after every step.
3. Test that feature in a real browser, then commit.
4. Remove the jQuery script tag only when the counts from step 1 reach zero for your code, inline scripts included.

## 4. Behavior that changes

| jQuery | Plain DOM trap |
|---|---|
| `$('.x').hide()` on nothing does nothing | `document.querySelector('.x').hidden = true` throws on `null`. Decide if missing is a bug or normal, then use `?.` or a check |
| `.on('click', '.item', fn)` delegated, `this` is the item | Use one listener with `event.target.closest('.item')`, and check it is inside the container |
| `return false` in a handler stops default and bubbling | Returns nothing in `addEventListener`. Call `event.preventDefault()` |
| `.trigger('change')` | Runs jQuery handlers only; `addEventListener` listeners do not run. Use `el.dispatchEvent(new Event('change', { bubbles: true }))`, which reaches both |
| `.trigger('cart:add', [item])` | Native listeners never see it. Use `new CustomEvent('cart:add', { detail: item, bubbles: true })`. jQuery handlers then read `event.originalEvent.detail` |
| `.data('count')` returns the number `1`, `true`, or a parsed object, and caches it | `dataset.count` is always a string and always current. Convert on purpose. Code that wrote with `.data(key, value)` never updated the attribute |
| `.html(text)` runs `<script>` tags in the string | `innerHTML` does not run them. Use `textContent` for text; for HTML from the server, sanitize, and move script logic into your code |
| `.show()` restores the old display value | The `hidden` attribute loses to any CSS `display` rule. Add `[hidden] { display: none !important; }` or toggle a class |
| `$(fn)` runs even if the page already loaded | A `DOMContentLoaded` listener added late never fires. Use `defer` scripts or check `document.readyState` |
| `$.each` stops on `return false` | `forEach` cannot stop. Use `for...of` with `break` |

## 5. AJAX to fetch

| `$.ajax` | `fetch` |
|---|---|
| Rejects on 404 and 500 | Resolves. Check `response.ok` |
| A plain object `data` is sent form-encoded, nested as `a[b]=1` | `URLSearchParams` turns nested objects into `[object Object]`. Send JSON and change the server, or build the keys yourself |
| Adds `X-Requested-With: XMLHttpRequest` on same-origin calls | Sends nothing. Servers that check it (for example Laravel `$request->ajax()`) return a redirect or HTML instead of JSON. Add the header, plus `Accept: application/json` |
| Sends the CSRF header from `$.ajaxSetup` | Add it in your wrapper |
| Parses JSON by guessing from the response | Call `response.json()` only on JSON responses |
| `timeout` option | Use `AbortSignal.timeout(ms)` |
| `.serialize()` skips file inputs and the submit button | `new FormData(form, event.submitter)` includes files and the clicked button. Disabled fields are skipped by both |
| `$.getJSON(url + '?callback=?')` is JSONP | Needs CORS on the server. Never load JSONP from an untrusted host |

Put these rules in one small client instead of repeating them; see javascript-fetch-wrapper.

## 6. Effects

Replace `fadeIn` and `slideToggle` with a class change and a CSS transition, or `element.animate()`. Respect `prefers-reduced-motion`. Code that waited for the animation callback should wait for `transitionend` or `animation.finished`, and also handle the case where no transition runs.

## 7. Prove it

- After each step, test the changed feature with keyboard and mouse, an empty result, a server error and a slow network.
- Watch the network panel: same URL, method, body format and headers as before.
- Before removing the script tag: `typeof window.jQuery` must not matter. Block the jQuery file in DevTools (Network, block request URL) and click through the main pages with the console open.
- Compare the JavaScript download size before and after.

## 8. Report back

Give the count of jQuery uses before and after, the plugins still depending on it, any request format that changed on the server side, and pages that were tested. Ask before removing jQuery from shared templates that other teams or plugins use, and before changing server endpoints to accept JSON.
