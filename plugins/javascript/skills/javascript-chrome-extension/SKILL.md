---
name: javascript-chrome-extension
description: Builds or fixes a Manifest V3 browser extension with the fewest permissions, a service worker that survives being stopped, safe messaging and a clean store review. Use when moving from Manifest V2, when state in the background disappears, when "Extension context invalidated", "Receiving end does not exist" or "Cannot access contents of the page" appears, when sendResponse returns undefined, or when the store rejects the extension for permissions or remote code.
license: MIT
---

# Manifest V3 extensions with few permissions

Most extension bugs come from treating the background service worker like a page that stays open, and most review problems come from asking for every permission at once. Start from the permissions and the lifecycle, then write features.

## 1. Read the extension first

- Open `manifest.json`: permissions, host permissions, content scripts, `minimum_chrome_version`.
- List each entry point: service worker, popup, options page, content scripts, injected functions. Each is a separate JavaScript world with its own variables.
- Check the store listing and privacy fields if the extension is published. A code change must still match them.

## 2. Ask for less

| Feature | Permission |
|---|---|
| Act on the current tab after a click on the icon, menu or shortcut | `activeTab` + `scripting` |
| Run on a few known sites | `host_permissions` for those sites only |
| A feature only some users want | `optional_permissions` / `optional_host_permissions`, requested from a click |
| Save settings | `storage` |
| Tab URLs and titles of all tabs | `tabs`, only if really needed |

- `activeTab` grants access to the current tab only after the user acts, and shows no install warning. It ends when the tab navigates.
- `<all_urls>` or `*://*/*` gives a strong warning and slows review. Use it only if the extension truly works on every site.
- Adding a permission that shows a new warning in an update **disables the extension** for existing users until they accept. Make new features optional permissions instead.
- `chrome.permissions.request()` must run inside a user gesture, such as a click handler in the popup.

## 3. The service worker gets stopped

Chrome stops the worker after about 30 seconds without events. Global variables are lost, and timers stop.

- Register every listener synchronously at the top level of the worker. A listener added after an `await` misses the event that woke the worker.
- Keep state in `chrome.storage.session` (memory, cleared when the browser closes) or `chrome.storage.local`. Read it at the start of each event.
- Use `chrome.alarms` for repeated work, not `setInterval`. Alarms can fire late, and one missed while the computer slept fires once afterwards.
- No DOM, no `localStorage`, no `XMLHttpRequest` in the worker. For DOM parsing or audio use an offscreen document.
- Long work: split it, or keep it in the popup or an offscreen document.

Storage limits: `local` about 10 MB unless `unlimitedStorage`; `sync` about 100 KB total, 8 KB per item and a write rate limit; `session` 10 MB and not visible to content scripts unless you call `chrome.storage.session.setAccessLevel`. Content scripts can read `local` and `sync`, so do not store secrets there.

## 4. Messages

```js
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (message?.type !== 'define' || typeof message.word !== 'string' || message.word.length > 50) {
    return false;
  }
  define(message.word).then(
    (result) => sendResponse({ ok: true, result }),
    (error) => sendResponse({ ok: false, error: String(error?.message ?? error) }),
  );
  return true;
});
```

- `return true` keeps the channel open for an async answer. Without it the sender gets `undefined`. An `async` listener returns a promise, not `true`; only newer Chrome versions accept that, so check the docs for the version you target before relying on it.
- Treat messages from content scripts as untrusted. A compromised page renderer can send anything a content script can. Never let a message choose a URL to fetch with the extension's host permissions, a script to run, or a storage key to overwrite.
- "Could not establish connection. Receiving end does not exist." means no listener in that tab: the content script never ran there (tab opened before install, restricted page) or the worker answered nobody. Catch it and inject the script, or show a message.

## 5. Running code in the page

```js
const [{ result }] = await chrome.scripting.executeScript({
  target: { tabId: tab.id },
  func: (selector) => [...document.querySelectorAll(selector)].map((el) => el.textContent.trim()),
  args: ['h1, h2'],
});
```

- `func` is converted to text and run in the page. It cannot use variables from the outer code. Pass data through `args`, which must be JSON-safe, and return JSON-safe values.
- Chrome pages, the extension store, other extensions and `view-source:` cannot be scripted. "Cannot access contents of the page" also appears when `activeTab` has ended because the tab navigated. Show the user a clear message for both.
- Content scripts share the DOM with the page but not its JavaScript. The page can read anything you put in the DOM and can fire fake events at your UI. Build injected UI inside a shadow root so the page's CSS does not break it.
- After the extension updates or reloads, old content scripts keep running but every `chrome.*` call throws "Extension context invalidated". Check `chrome.runtime?.id` before calls, and remove the old UI and listeners when it is gone.

## 6. Store rules that cause rejections

- All code in the package. No remote scripts, no `eval`, no `new Function`. Loading remote data is fine, remote code is not.
- One clear purpose, described the same way in the listing.
- A privacy policy and matching disclosures if any user data leaves the browser, including page URLs.
- A short reason for each permission in the developer dashboard.
- Minified code is allowed. Obfuscated code is rejected.

## 7. Prove it

- Load unpacked, then click "Service worker" on the extensions page and stop it. Use the feature again: it must still work. Inspecting the worker keeps it running, so close that window during lifecycle tests.
- Test on a page opened before install, a `chrome://` page, the store, and a page that navigates after the popup opened.
- Reload the extension while a content script is active. No error loop in the page console.
- Automated: Playwright can load an unpacked extension with a persistent context and `--load-extension`, and returns the worker from `context.serviceWorkers()`.
- Package from the extension folder so `manifest.json` sits at the root of the zip, and raise `version` every release.

## 8. Report back

List the permissions with the reason for each, what data leaves the browser and where, and what was tested on restricted pages and after a worker stop. Publishing to the store, adding a warning permission to a live extension, and changing the privacy disclosures need the user's approval.
