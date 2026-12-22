---
name: react-effects-cleanup
description: Goes through the useEffect calls in React components, removes the ones that should be render logic or event handlers, and fixes the rest with proper cleanup, race handling and honest dependencies. Use when an effect runs twice in development, loops with "Maximum update depth exceeded", shows stale data after fast clicks, leaks a listener or socket, or when the hooks lint rule complains about missing dependencies or set-state-in-effect. For a full component review use react-component-review.
license: MIT
---

# Fixing and removing effects

Most broken effects should not exist. An effect is for keeping a component in sync with something outside React: a socket, a browser API, a third-party widget. Effects that copy state, react to clicks, or chain other effects cause extra renders, flicker and loops, and no dependency trick fixes that.

## 1. Collect and sort

List every `useEffect` and `useLayoutEffect` in the scope:

```bash
grep -rnE 'use(Layout)?Effect\(' src --include='*.jsx' --include='*.tsx' --include='*.js' --include='*.ts'
```

Put each one into a row of this table before changing code.

| The effect... | Replace with |
|---|---|
| Sets state computed from props or other state | Compute during render; `useMemo` only if measured as slow |
| Resets state when a prop such as `userId` changes | `key={userId}` on the component |
| Adjusts part of the state when a prop changes | Store the previous prop and compare during render, or restructure |
| Runs because a click or submit changed state | Move the code into that event handler |
| Calls the parent's `onChange` after local state changed | Call it in the same handler, or lift the state up |
| Sets state that triggers another effect | One handler that computes the next state at once |
| Fetches data | The framework's data loading, a query library, or the race-safe pattern below |
| Subscribes to a browser or library store | `useSyncExternalStore` |
| Connects to something outside React and needs cleanup | Keep it, and write the cleanup |
| Initializes the app once | Module-level code, or a module-level guard flag |

The React rule set in `eslint-plugin-react-hooks` flags several of these (`set-state-in-effect`, `exhaustive-deps`). Run it, and treat its warnings as a list of suspects, not as orders to add dependencies.

## 2. Effects that stay

Every effect that starts something must stop it in the cleanup. React runs the cleanup before the effect runs again and on unmount. In development with Strict Mode, React mounts, cleans up and mounts again on purpose: if that breaks the feature, the cleanup is missing.

```jsx
function UserCard({ userId }) {
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    fetch(`/api/users/${encodeURIComponent(userId)}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((user) => setState({ status: 'done', user }))
      .catch((error) => {
        if (error.name !== 'AbortError') setState({ status: 'error', error });
      });
    return () => controller.abort();
  }, [userId]);

  if (state.status === 'loading') return <p>Loading...</p>;
  if (state.status === 'error') return <p role="alert">Could not load the user.</p>;
  return <h2>{state.user.name}</h2>;
}
```

The abort stops an old answer from overwriting a newer one when `userId` changes fast. Without it, the slower request wins.

## 3. Dependencies

The dependency list is not a choice; it is every reactive value the effect reads. When the list feels wrong, change the code, not the list:

- An object or function created during render changes every time. Create it inside the effect, or move it outside the component.
- State only used to compute the next state: use the updater form `setCount((c) => c + 1)` and drop `count`.
- A value the effect must read but should not restart for, such as the current theme in an analytics call: use `useEffectEvent` (React 19.2 and later).

```jsx
function ChatRoom({ roomId, theme }) {
  const onConnected = useEffectEvent(() => {
    showNotification('Connected', theme);
  });

  useEffect(() => {
    const connection = createConnection(roomId);
    connection.on('connected', onConnected);
    connection.connect();
    return () => connection.disconnect();
  }, [roomId]);
}
```

Rules for effect events: call them only from inside effects, never pass them to other components, never put them in a dependency list, and do not use them to hide a value that really should restart the effect.

`// eslint-disable-next-line react-hooks/exhaustive-deps` is a bug report waiting to happen. Remove each one you find and fix the reason instead.

## 4. Browser stores

```jsx
function subscribe(callback) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

export function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}
```

`subscribe` lives outside the component so it keeps the same identity. The third argument is the value used during server rendering.

## 5. Layout effects

Use `useLayoutEffect` only to measure the DOM and adjust before paint, such as positioning a tooltip. It blocks painting, and it does not run on the server. Everything else uses `useEffect`.

## 6. Prove it

- Keep Strict Mode on. Mount and unmount the component, then check the network panel and the listeners list (`getEventListeners(window)` in the Chrome console) for leftovers.
- Change the prop quickly in a test or with network throttling: the last value must win.
- Count renders with the React DevTools profiler before and after removing derived-state effects.
- Run the hooks lint rules with zero warnings for the files touched.

## 7. Report back

List each effect with its row from the table and what replaced it, the leaks or races fixed, and any effect kept on purpose with the reason. Changes to effects that send analytics, payments or emails can change how often they fire, so confirm the expected count with the user before release.
