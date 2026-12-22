---
name: performance-third-party-scripts
description: Takes stock of every third-party script and tag on a site, measures what each costs in main-thread time and bytes, and removes, delays, gates on consent or replaces each one with a lighter facade. Use when tags, pixels, chat widgets, video embeds, A/B testing or a tag manager slow the page, Lighthouse flags third-party code, INP is hurt by marketing scripts, or nobody knows what the tag manager loads.
license: MIT
---

# Third-party scripts

Nobody owns the tag manager. Over the years it collects pixels for campaigns that ended, two analytics tools, a heatmap, a chat widget and an A/B tool that hides the page while it loads. Each was "only one small script". The work here is mostly asking who still needs what, then loading the rest later.

## 1. Build the inventory

For the main templates, record every third-party request:

- DevTools Network panel grouped by domain, and the Performance panel's third-party summary of main-thread time.
- Lighthouse 13 third parties insight (transfer size and main-thread time per entity).
- The tag manager container export: every tag, its trigger, the date it was added and who asked for it.
- Hard-coded scripts in the theme or layout, and scripts added by plugins or apps.

One row per vendor: purpose, owner in the business, pages it runs on, bytes, main-thread time, whether it sets cookies, consent category, and whether anyone looked at its data in the last 90 days.

## 2. Decide per vendor

| Situation | Action |
| --- | --- |
| No owner, or data unused | Remove |
| Duplicate purpose (two analytics, two heatmaps) | Keep one |
| Needed only on some pages | Load only there (checkout pixel on checkout) |
| Needed but not at start | Load after the page is interactive, or on first interaction |
| Heavy embed (video, map, chat, social) | Facade: static preview, real embed on click |
| Needs consent | Load only after consent, through the consent tool |
| Hides the page while loading (anti-flicker) | Remove the hiding or cap it very short; run tests server-side if possible |

Removing marketing tags is a business decision; present the inventory and get sign-off.

## 3. Loading patterns

All scripts get `async` or `defer`. `document.write` from third parties is blocked by Chromium on slow connections and should go.

Load on first interaction for widgets nobody needs immediately:

```js
function loadChatWidget() {
  const s = document.createElement('script');
  s.src = 'https://chat.example-vendor.com/widget.js';
  s.async = true;
  document.head.append(s);
}
const events = ['pointerdown', 'keydown', 'scroll'];
const once = () => { events.forEach((e) => removeEventListener(e, once)); loadChatWidget(); };
events.forEach((e) => addEventListener(e, once, { once: true, passive: true }));
```

Facade for a video embed, keeping a real button for keyboard users:

```js
document.querySelectorAll('button[data-video-id]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(btn.dataset.videoId)}?autoplay=1`;
    iframe.title = btn.dataset.title || 'Video';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.width = String(btn.clientWidth);
    iframe.height = String(btn.clientHeight);
    btn.replaceWith(iframe);
  }, { once: true });
});
```

The button holds the thumbnail image and the video title, with the same size as the player so nothing shifts.

Other options: move analytics to server-side collection where the vendor supports it; host static vendor files yourself only if the vendor allows and you can keep them updated.

## 4. Tag manager rules

- Triggers on specific pages and events, not "All pages" by default.
- No custom HTML tags that inject more loaders without review.
- Consent checks inside the container match the banner categories.
- Publish rights limited to a few people; keep a changelog of versions.
- Review the container every quarter against the inventory.

## 5. Security and privacy

A third-party script runs with full access to the page, including form fields. On payment pages this matters most: PCI DSS 4.0 requires an inventory and justification of scripts on payment pages and detection of unauthorised changes. Keep payment pages free of marketing tags where possible. Use Subresource Integrity (`integrity` attribute) for fixed-version files from a CDN; it cannot be used for scripts the vendor changes in place. A Content Security Policy listing allowed script hosts limits what an injected tag can load.

## 6. Measure the effect

Compare, on the same throttled lab profile, main-thread time from third parties and Total Blocking Time before and after, and track field INP and LCP by page group over the following weeks. Also check that the business data still arrives: conversions, analytics sessions, ad attribution.

## Report

Provide the inventory with the decision per vendor, the changes made, lab numbers before and after, the business owners who signed off removals, and checks that tracking still works. Removing or delaying tags changes marketing data and consent behaviour; get explicit approval from the owner and whoever handles privacy before publishing the container.
