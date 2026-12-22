---
name: react-forms
description: Builds React 19 forms with actions, useActionState, useFormStatus and useOptimistic, including server errors per field, pending states, no double submits and values that survive a failed submit. Use when a form clears itself after a validation error, when the submit button does not show pending, when useFormStatus always says false, when a form submits twice, or when moving from onSubmit and useState per field to form actions. For the plain browser validation layer use javascript-form-validation; for Next.js action security use nextjs-server-actions.
license: MIT
---

# Forms with actions

React 19 forms are short to write and easy to get subtly wrong: the form resets its fields after every action that does not throw, a thrown error replaces the form with an error screen, and `useFormStatus` silently reads the wrong form. Design the returned state first, then the markup.

## 1. Check the setup

- React 19 or later for `<form action={fn}>`, `useActionState`, `useFormStatus` and `useOptimistic`. Check `package.json`.
- Is the action a Server Function (Next.js `'use server'`) or a client function that calls an API? Server Functions work before JavaScript loads; client functions do not.
- Is a form library already in use? Keep it for complex dynamic forms instead of mixing two models in one form.
- Where are the real validation rules? The server decides. Client checks only give faster feedback.

## 2. Decide the state shape

The action returns everything the form needs to show after a submit:

```js
const initialState = { values: { name: '', email: '' }, errors: {}, message: null };
```

- `values`: what the user sent. After an action finishes without throwing, React resets uncontrolled fields to their default values, **also when it returned validation errors**. Returning the values and using them as `defaultValue` keeps the user's input.
- `errors`: field name to message list, as the server sends them.
- `message`: one line for the whole form, such as "Saved." or "Could not reach the server."

Return expected failures (validation, conflict, network down). Throw only for real bugs: a thrown error cancels queued submits and shows the nearest error boundary instead of the form.

## 3. The form

```jsx
'use client';
import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';

async function saveProfile(previousState, formData) {
  const values = {
    name: String(formData.get('name') ?? ''),
    email: String(formData.get('email') ?? ''),
  };
  let response;
  try {
    response = await fetch('/api/profile', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(values),
    });
  } catch {
    return { values, errors: {}, message: 'Could not reach the server. Try again.' };
  }
  if (response.status === 422) {
    const body = await response.json();
    return { values, errors: body.errors ?? {}, message: 'Please fix the marked fields.' };
  }
  if (!response.ok) return { values, errors: {}, message: 'Saving failed. Try again later.' };
  return { values, errors: {}, message: 'Saved.' };
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending}>{pending ? 'Saving...' : 'Save'}</button>;
}

function Field({ name, label, type = 'text', state }) {
  const errors = state.errors[name];
  return (
    <p>
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        type={type}
        defaultValue={state.values[name]}
        aria-invalid={errors ? true : undefined}
        aria-describedby={errors ? `${name}-error` : undefined}
      />
      {errors && <span id={`${name}-error`}>{errors.join(' ')}</span>}
    </p>
  );
}

export function ProfileForm({ initialValues }) {
  const [state, formAction] = useActionState(saveProfile, { values: initialValues, errors: {}, message: null });
  return (
    <form action={formAction}>
      <Field name="name" label="Name" state={state} />
      <Field name="email" label="Email" type="email" state={state} />
      <p role="status">{state.message}</p>
      <SubmitButton />
    </form>
  );
}
```

- `useFormStatus` reads the form it is rendered **inside**. Called in the component that renders the `<form>`, it always says `pending: false`. Put it in a child, as `SubmitButton` does.
- The disabled button blocks a second click while the action runs, and Enter does not submit a form whose default button is disabled. If several submits still reach a `useActionState` action, they run one after another, not in parallel. The server should still reject duplicates.
- With `useActionState` the action's first argument is the previous state. Moving an existing `(formData)` action into it without changing the signature reads the state as form data.
- The status line uses `role="status"` so screen readers announce the result.

## 4. Other patterns

- **Controlled fields** (live character count, dependent selects): keep `useState` for those fields only. React does not reset controlled values.
- **Keep the old `onSubmit` style**: call `event.preventDefault()` and run the work inside `startTransition`. Nothing resets then, which suits multi-step forms.
- **Reset on purpose**: after a successful save in a form that should clear, the automatic reset does it. To clear in other cases, change the form's `key`, or call `requestFormReset(form)` inside a transition.
- **Several buttons**: give a button `formAction={otherAction}` to run a different action, such as "Save draft".
- **Instant feedback**: `useOptimistic` shows the expected result while the action runs. Call its setter inside the action or a transition. It returns to the real state when the action finishes, so a failure rolls back by itself; tell the user it failed.
- **Pending outside the form**: `useActionState` also returns `isPending` as its third value.

## 5. Traps

- Client-only checks are not security. The server must validate every field again, check the user may change this record, and ignore fields it did not expect.
- `formData.get()` returns `null` for missing fields and a `File` for file inputs. Convert values on purpose.
- Unchecked checkboxes are not sent at all. Read them as `formData.has('newsletter')`.
- Do not mirror every field in `useState` "to keep the values". That brings back re-renders per key press and the reset question for nothing.
- The automatic reset also clears file inputs. Tell the user to pick the file again, or upload it separately first.

## 6. Prove it

Test with a real browser or Testing Library: submit with server errors and check that the values stay and the errors are linked to their fields; submit with the network blocked; double-click Save and count requests; use only the keyboard. For a Server Function, also submit with JavaScript disabled.

## 7. Report back

Describe the state shape, which errors come from the server, and how double submits are prevented. Forms that send emails, take payments or delete data need the user's approval before testing against real services; use a test endpoint.
