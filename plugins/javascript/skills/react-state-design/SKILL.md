---
name: react-state-design
description: Decides where each piece of React state belongs, among local state, lifted state, the URL, a server cache, form state, context or an external store, and removes duplicated or derived state that falls out of sync. Use when props are passed through many layers, when two parts of the screen disagree, when filters are lost on reload or back, when a context change re-renders the whole app, when copying fetched data into a global store, or when "The result of getSnapshot should be cached" appears. For effect problems use react-effects-cleanup.
license: MIT
---

# Where state should live

State bugs are mostly placement bugs: the same fact stored twice, server data copied into client state, or filters held in memory where the back button cannot see them. Decide the home of each value before choosing a library.

## 1. List the values

For the feature in question, write down each value the UI shows or depends on, and answer three questions:

1. Can it be computed from other values? Then it is not state.
2. Who owns the truth: the server, the URL, the user's current input, or this component?
3. Who reads it and who changes it?

## 2. Pick the home

| The value is... | Home |
|---|---|
| Computed from props or other state | Nothing; compute it during render |
| Used by one component | `useState` there |
| Shared by siblings | The closest common parent, passed down |
| Something a user would bookmark, share or expect after Back: filters, sort, page, tab, search text, selected item | The URL |
| Data from the server | The framework's data loading or a server cache library; never a copy in `useState` or a global store |
| Typed in a form until submit | Uncontrolled inputs and `FormData`, or the form library |
| Rarely changing and needed deep in the tree: theme, locale, signed-in user | Context |
| Changed often and read in many distant places: editor document, player position | An external store with selectors |
| Needed between renders but never shown: timer ID, previous value, DOM node | `useRef` |

Start at the top of the table and move down only when a row does not fit. Most apps need much less global state than they have.

## 3. Shape it

```js
const initial = { status: 'idle', items: [], selectedId: null, error: null };

function reducer(state, action) {
  switch (action.type) {
    case 'loaded':
      return { ...state, status: 'ready', items: action.items, error: null };
    case 'failed':
      return { ...state, status: 'error', error: action.error };
    case 'selected':
      return { ...state, selectedId: action.id };
    case 'removed':
      return {
        ...state,
        items: state.items.filter((item) => item.id !== action.id),
        selectedId: state.selectedId === action.id ? null : state.selectedId,
      };
    default:
      throw new Error(`Unknown action ${action.type}`);
  }
}

const selectedItem = (state) => state.items.find((item) => item.id === state.selectedId) ?? null;
```

- Store the selected **ID**, not a copy of the item. A copy goes stale when the item is edited or deleted.
- One `status` field instead of `isLoading`, `isError` and `isDone`, which can all be true at once.
- Large lists edited by ID: store them as an object keyed by ID plus an array of IDs for order.
- Move to `useReducer` when several values change together or the same change happens from many places. A reducer can be tested without rendering.

## 4. URL state

- Treat URL parameters as user input: check and default them, because anyone can type `?page=-1&sort=drop`.
- Use replace, not push, for typing in a search box or moving a slider, so Back does not step through every key press. Use push for real navigation such as changing tabs or pages.
- Keep the URL short: IDs and filter values, not whole objects.
- In Next.js, `useSearchParams` in a prerendered route makes everything up to the nearest `<Suspense>` boundary render only in the browser, and the build reports a client hook outside Suspense. Wrap the component that reads it in `<Suspense>`. Pages receive `searchParams` as a promise in current versions; read the bundled docs for the installed version.

## 5. Context and stores

- Every consumer re-renders when the context value changes. Pass a memoized value, split fast-changing values (such as cursor position) from slow ones, and keep providers as low in the tree as possible.
- Context is a way to pass values, not a store. For frequent updates read by many components, use a store with selectors so each component re-renders only for its own slice.
- A selector that returns a new object or array on every call makes `useSyncExternalStore` loop, with the error about `getSnapshot` being cached. Return existing values, or use the store's shallow-compare helper.
- On a server-rendered app, a store created at module level is shared by **every request on that server**. One user's data can appear in another user's page. Create the store per request inside a provider, and keep user data out of module-level variables.

## 6. Reset and preserve

- To reset all state of a component when the entity changes, render it with `key={entity.id}`. This beats an effect that resets fields one by one.
- State is kept when the same component stays at the same position in the tree. Two different branches of a ternary rendering the same component share state; give them different keys if they should not.

## 7. Prove it

- Reload the page and press Back after filtering: the view stays.
- Edit or delete the selected item: no stale copy is shown.
- Open the React DevTools profiler, change a fast value, and check that unrelated parts do not re-render.
- With server rendering, load the page as two different users in separate browsers at the same time and compare.

## 8. Report back

Give a table of each value with its old and new home, duplicates removed, and any URL format that changed. Changing URL parameters breaks saved links and marketing links, so ask the user before renaming them, and keep the old names working with a redirect or a fallback.
