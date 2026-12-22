---
name: laravel-blade-components
description: Builds reusable Laravel Blade components with props, slots and attribute merging that behave predictably, stay escaped and do not run queries per render. Use when creating buttons, inputs, cards, modals or layouts as components, classes passed to a component are lost or duplicated, a prop shows up as an HTML attribute, slots render empty, or a component inside a loop makes many queries.
license: MIT
---

# Laravel Blade components

Components go wrong in quiet ways: a `class` passed by the caller is dropped, a prop leaks into the HTML as an attribute, user text is printed raw, or a class component queries the database each time it renders in a table of 200 rows.

## 1. Pick the kind

| Need | Use |
| --- | --- |
| Markup with a few options | Anonymous component in `resources/views/components` with `@props` |
| Logic before rendering (formatting, computed values) | Class component (`php artisan make:component`) |
| Page shell | Layout component with named slots |
| Interactivity with server state | Livewire, not a Blade component |

Anonymous components cover most needs and are easier to read.

## 2. Props and attributes

```blade
{{-- resources/views/components/button.blade.php --}}
@props([
    'variant' => 'primary',
    'type' => 'button',
])

<button
    type="{{ $type }}"
    {{ $attributes->class([
        'btn',
        'btn-primary' => $variant === 'primary',
        'btn-danger' => $variant === 'danger',
    ]) }}
>
    {{ $slot }}
</button>
```

- Names listed in `@props` become variables and are removed from `$attributes`. Anything not listed passes through to the HTML. If `variant="danger"` appears in the rendered markup, it is missing from `@props`.
- `$attributes->merge(['class' => 'btn'])` joins classes: the component's first, then the caller's. For every other attribute, the caller's value replaces the default. So `merge(['type' => 'button'])` lets the caller send `type="submit"`.
- Use `$attributes->class([...])` for conditional classes. Use `->except([...])`, `->only([...])` or `->whereStartsWith('wire:model')` to send attributes to an inner element.
- Pass PHP values with a colon: `:disabled="$order->isLocked()"`. Without the colon you pass the string.
- Use `::` to pass a literal colon attribute for Alpine, as in `::class="{ open: isOpen }"`.

## 3. Slots

```blade
<x-card>
    <x-slot:title>Invoice {{ $invoice->number }}</x-slot>

    {{ $invoice->notes }}

    <x-slot:footer class="justify-end">
        <x-button type="submit">Save</x-button>
    </x-slot>
</x-card>
```

In `card.blade.php`, print `{{ $title }}`, `{{ $slot }}` and `{{ $footer }}`, and use `$footer->attributes` for the slot's own attributes. Check `$slot->isEmpty()` or `$slot->hasActualContent()` before printing wrappers, or an empty footer still draws a bordered box. Make optional slots optional with `@props(['footer' => null])`.

`@aware(['variant'])` lets a child component read a prop from its parent, such as list items reading the list's size.

## 4. Escaping

`{{ }}` escapes. `{!! !!}` does not. A component that prints a prop with `{!! !!}` is an XSS hole for every caller that passes user text. If a component must render trusted HTML, accept an `HtmlString` and print it with `{{ }}`; Blade does not double-escape it.

Never build a Blade template string from user data and render it (`Blade::render`, inline component templates). That executes code.

## 5. Performance

- Class components are created on every render. A constructor that runs a query runs once per row in a loop. Pass the data in instead, and load it in the controller.
- Anonymous components cost a view include each time. Thousands per page add up; check with Debugbar before blaming the database.
- Run `php artisan view:cache` on deploy so templates compile once.

## 6. Organization

- `components/form/input.blade.php` is used as `<x-form.input>`.
- A directory with a file of the same name (`components/card/card.blade.php`) or `index.blade.php` acts as the root: `<x-card>`, while `<x-card.header>` uses the sibling file.
- Accessible defaults belong in the component: label linked to input with `for` and `id`, `aria-describedby` for errors, `type="button"` on buttons that should not submit.

## 7. Test

```php
public function test_button_merges_caller_classes_and_type(): void
{
    $html = (string) $this->blade('<x-button class="mt-2" type="submit" variant="danger">Go</x-button>');

    $this->assertStringContainsString('class="btn btn-danger mt-2"', $html);
    $this->assertStringContainsString('type="submit"', $html);
    $this->assertStringNotContainsString('variant=', $html);
}
```

Also test that user text passed in a slot or prop comes out escaped.

## Report

List the components created or changed, their props and slots, the attribute rules (what merges, what overrides), any `{!! !!}` removed, and the tests. Note call sites that rely on old behavior and need updating.
