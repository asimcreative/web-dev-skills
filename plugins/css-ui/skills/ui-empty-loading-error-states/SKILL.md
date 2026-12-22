---
name: ui-empty-loading-error-states
description: Designs and builds the states teams forget, meaning empty, first use, loading, partial, slow, offline, error and permission denied, for lists, dashboards, forms and pages. Use when a screen shows a blank area or endless spinner, errors appear as raw messages or JSON, skeletons jump when data arrives, a list with no results looks broken, or someone asks to handle loading and error states properly. For form field errors see html-accessible-forms.
license: MIT
---

# UI empty, loading and error states

Designs usually show the screen full of good data. Real users see it empty on day one, loading on a slow phone, broken when an API fails, and half-filled when one widget times out. Map every state of every data area, then give each one a purpose: tell the user what is happening and what to do next.

## 1. Make the state map

For each area that shows remote data, list which of these can happen, and how the code knows:

| State | Trigger | Must show |
| --- | --- | --- |
| Loading, first time | No data yet | Shape of the content, no fake data |
| Loading, slow | Still waiting after a few seconds | A reassuring message, cancel or retry if possible |
| Refreshing | Data shown, new data coming | Keep old data, small indicator |
| Empty, first use | Nothing created yet | What this is for and the action to start |
| Empty, no results | Filter or search matched nothing | The filter used, a way to clear it |
| Partial | Some parts failed | What loaded, what did not, retry for that part |
| Error | Request failed | Plain message, retry, a way out |
| Offline | No network | That it is the connection, what still works |
| No permission | 403 | Who to ask, not a generic error |
| Not found | 404 | Search or a link to the list |

Code with a single `loading` boolean cannot express this. Use one status value per area: `idle`, `loading`, `success`, `empty`, `error`, and keep the previous data during refresh.

## 2. Loading

- Under about 300 ms, show nothing. A flashing spinner feels slower than a short wait. Delay the indicator.
- Use skeletons that match the final layout size, so nothing jumps when data arrives (CLS). Reserve image sizes with `width` and `height` or `aspect-ratio`.
- Do not animate skeletons under reduced motion; a static gray shape is enough.
- Mark the area busy for assistive technology: `aria-busy="true"` on the region while loading, and announce completion only when it matters ("12 results"), through a live region that already exists in the page.
- After about 5 to 10 seconds, change the message: "This is taking longer than usual." Give a retry if the request can be repeated safely.
- Buttons that start work: disable repeated clicks, show progress in the button, keep its width so the layout does not shift. Never disable before the click.

## 3. Empty

First use and "no results" are different states with different copy.

- **First use:** one sentence on what will appear here, one primary action ("Add your first product"), optionally a link to help or an import. No sad illustrations taking half the screen in admin tools.
- **No results:** repeat what was searched, offer to clear filters, suggest a correction. Keep the filters visible.
- **Cleared by the user** (inbox zero, all tasks done): a short confirmation is enough.

Empty states are also where users without permission to create land. Hide the "Add" action for them and say who can.

## 4. Errors

- Say what happened in plain words, whether it is the user's or the system's fault, and what to do: "We could not load your orders. Check your connection and try again."
- Never show raw messages, stack traces, SQL or JSON to users. Log them with an ID, and show the ID so support can find it.
- Keep what the user typed. A failed save must not empty the form.
- Retry: a button, and for idempotent requests an automatic retry with backoff. Do not retry payments or other actions that create things without an idempotency key.
- Scope the error. One failing widget shows its own message; it should not replace the whole dashboard.
- Put the message where the user is looking, and for important ones move focus to it or announce it with `role="alert"`, used sparingly.

Map status codes to messages once, in one place:

| Code | Message idea |
| --- | --- |
| 400, 422 | Field errors next to the fields |
| 401 | Session expired, sign in again, return here after |
| 403 | No access, who can grant it |
| 404 | Not found, link back to the list |
| 409 | Changed by someone else, reload or compare |
| 429 | Too many attempts, when to try again |
| 5xx, network | Our side or the connection, retry |

## 5. Offline and slow networks

Listen for `online` and `offline` events, but do not trust them alone; a request can fail with the network "online". Show a banner while offline, keep read-only data visible, and queue or block writes clearly. Test with the browser's network throttling and offline mode.

## 6. Build and test the states

- Make every state reachable on purpose: a story or test page per state, or a debug query parameter in development that forces it. States that cannot be shown are not reviewed.
- Test with a slow 3G profile, offline, a server returning 500 and 403, an empty account, and an account with 10,000 records.
- Check that each state is translated, readable at 320 px and 200% zoom, and works in dark mode.

## Report

Give the state map per area, how each state is shown and announced, the status-to-message table, how errors are logged and identified, and which states were tested and how. Wording of error and empty messages should be reviewed by the user or their content owner.
