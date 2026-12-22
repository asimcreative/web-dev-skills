---
name: react-component-review
description: Reviews React components for real bugs first, such as wrong keys, mutated state, stale closures, hydration mismatches, leaked secrets in client props and unsafe HTML, then for needless effects, memoization and accessibility gaps, and reports findings by severity with small fixes. Use when asked to review a React or Next.js component or pull request, when a list shows the wrong item after a delete, when "Hydration failed" or "Each child in a list should have a unique key" appears, or before merging UI code. To rewrite effects in depth use react-effects-cleanup.
license: MIT
---

# Reviewing React components

Reviews often spend their time on naming and `useCallback`, and miss the bug where deleting row two removes the text of row three. Read for behavior first, style last, and write each finding so the author can fix it without guessing.

## 1. Set up

- Note the React version and whether the React Compiler is on (`babel-plugin-react-compiler`, or `reactCompiler: true` in `next.config`). With it on, most hand-written `useMemo` and `useCallback` are not needed, and code that breaks the Rules of React is quietly left unoptimized.
- Note whether the files run on the server (Server Components, server rendering) or only in the browser.
- Run the hooks lint rules (`eslint-plugin-react-hooks`, recommended preset) and the type checker. Use their output as leads, then read the code yourself.
- If possible, run the component and use it: type, delete, go back, switch quickly between items.

## 2. Bugs, in this order

**Identity and state**

- Keys from the array index in a list that can be reordered, filtered or deleted. State and input text stick to the wrong row. Keys from `Math.random()` remount every row on every render. Use a stable ID from the data.
- State changed in place: `items.push(x); setItems(items)` or `user.name = v`. React sees the same object and may skip the update. Copy instead.
- A component defined inside another component. It is a new type on every render, so its state and focus reset. Move it out.
- The same data in two states that can disagree, such as `items` and `selectedItem` as a copy. Keep `selectedId` and look the item up.
- Values read in a `setTimeout`, interval or subscription callback that were captured at an old render. Use the updater form or a ref that holds the latest value.

**Rendering**

- `{count && <Badge />}` prints `0` when the count is zero. Use `count > 0 &&`.
- Side effects during render: writing to a ref, a global, `localStorage`, or calling an API. Render must be pure, because React may run it more than once.
- `value={maybeUndefined}` on an input switches it between uncontrolled and controlled. Default it to `''`.
- A context value created as a new object on each render re-renders every consumer. Memoize it, or split the context.

**Server and hydration**

- Output that differs between server and browser: `Date.now()`, `Math.random()`, locale formatting without a fixed time zone, `typeof window` checks inside render. Each causes a hydration mismatch.
- Invalid HTML nesting such as a `<div>` inside a `<p>`, or a link inside a link. The browser repairs it and hydration then fails.
- A Server Component passing a whole database record to a Client Component. Every prop is sent to the browser, including fields like `passwordHash` or internal notes. Pass only the fields shown.
- `'use client'` at the top of a large tree, or on a file that imports server-only code. Keep the boundary as low as possible, and mark server modules with `import 'server-only'`.

**Safety**

- `dangerouslySetInnerHTML` with anything that came from a user or an API without sanitizing.
- `href` or `src` built from user data without checking the scheme is `http:` or `https:`.
- Tokens or keys in client code or in `NEXT_PUBLIC_` variables. They are public.

**Effects and data**

- Effects that copy props into state, react to events, or fetch without cancelling. Point to react-effects-cleanup.
- Two requests where the slower, older one can overwrite the newer answer.

## 3. Then accessibility

- Clickable `div` or `span` elements: use `button` or `a`, which give focus and keyboard support for free.
- Inputs without a visible label tied by `htmlFor`, errors not linked with `aria-describedby`.
- Dialogs that do not move focus in, trap it, and return it on close. Native `<dialog>` with `showModal()` does most of this.
- Icons without text, images without `alt`, and color as the only signal.

## 4. Last, cost and style

- Memoization without a measured problem. Without the compiler, `useMemo` and `useCallback` help only when they keep a prop stable for a memoized child or an effect dependency.
- Large components that mix data loading, state and layout. Suggest a split only when it fixes a concrete problem in this change.
- Naming and file layout: mention once, do not block the merge.

## 5. Write the findings

```text
[bug] src/cart/CartList.tsx:42
Index used as key in a list with delete. After deleting row 2, row 3 shows row 2's quantity input.
Fix: key={item.id}.

[risk] src/app/account/page.tsx:18
The full user row is passed to <ProfileForm>, so passwordHash reaches the browser.
Fix: pass { name, email } only.
```

- Order: `bug` (wrong behavior now), `risk` (security, data, likely bug), `a11y`, `perf` (measured), `nit`.
- Give the line, what the user would see, and the smallest fix. Show a reproduction when you ran one.
- Say what you did not review, such as styles or tests.
- Praise is optional; vague comments like "could be cleaner" are not useful.

## 6. Report back

Hand back the list of findings by severity, which ones you confirmed by running the code, and any that need a product decision. Do not push fixes to the author's branch, approve or merge the pull request unless the user asked for that.
