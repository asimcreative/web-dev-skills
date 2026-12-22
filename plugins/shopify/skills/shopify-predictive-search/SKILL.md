---
name: shopify-predictive-search
description: Adds or repairs Shopify search suggestions so they are fast, accessible and work in every store language. Use when the search dropdown shows old results, no results or a 417, 422 or 429 error, when it cannot be used with the keyboard, when suggestions differ from the full search page, or when a theme needs product, collection, page and query suggestions while typing.
license: MIT
---

# Shopify predictive search

The request itself is simple. The failures are around it: old answers that arrive after new ones, a list that keyboard users cannot reach, and a language where suggestions do not work at all.

## 1. Learn the facts first

- Does the base theme have it? Dawn and Horizon do. A setting may only be turned off.
- Which languages are active? Test each one now with the URL in step 2. An unsupported language returns 417, and the page must then act as a normal search form.
- Is a search app installed? Two dropdowns on one input is a common bug. Choose one.
- What should appear: products only, or also collections, pages, articles and suggested queries?
- Should sold-out products show? The options are show, hide, and last. The default is last.

## 2. Choose the response

| Way | Endpoint | Use when |
|---|---|---|
| HTML from a section | `search/suggest?q=...&section_id=...` | Normal theme. Money, translations and escaping are done in Liquid |
| JSON | `search/suggest.json?q=...` | Custom front end that needs data |

Both start from `routes.predictive_search_url`, never from a fixed `/search/suggest`, or a buyer in French gets English results.

| Parameter | Values |
|---|---|
| `resources[type]` | `product`, `page`, `article`, `collection`, `query`, joined with commas |
| `resources[limit]` | 1 to 10, default 10 |
| `resources[limit_scope]` | `all` shares the limit between the types, `each` gives it to every type |
| `resources[options][unavailable_products]` | `show`, `hide`, `last` |

`limit_scope=all` can fill the list with one type. Use `each` with a small limit if every group should appear.

## 3. The form and the section

Start from a form that works without JavaScript:

```liquid
<predictive-search data-url="{{ routes.predictive_search_url }}">
  <form action="{{ routes.search_url }}" method="get" role="search">
    <label for="search-input">{{ 'general.search.search' | t }}</label>
    <input
      id="search-input"
      type="search"
      name="q"
      value="{{ search.terms | escape }}"
      role="combobox"
      aria-expanded="false"
      aria-controls="search-results"
      aria-autocomplete="list"
      autocomplete="off"
    >
    <div id="search-results" role="listbox" aria-label="{{ 'general.search.search' | t }}" hidden></div>
    <p class="visually-hidden" role="status" data-status></p>
  </form>
</predictive-search>
```

`sections/predictive-search.liquid`:

```liquid
{%- if predictive_search.performed -%}
  {%- assign products = predictive_search.resources.products -%}
  {%- assign queries = predictive_search.resources.queries -%}
  <div data-results data-count="{{ products.size | plus: queries.size }}">
    {%- for query in queries -%}
      <a role="option" id="search-option-query-{{ forloop.index }}" href="{{ query.url }}" tabindex="-1" aria-selected="false">
        {{ query.styled_text }}
      </a>
    {%- endfor -%}
    {%- for product in products -%}
      <a role="option" id="search-option-product-{{ forloop.index }}" href="{{ product.url }}" tabindex="-1" aria-selected="false">
        {{ product.featured_media | image_url: width: 120 | image_tag: loading: 'lazy', alt: '' }}
        {{ product.title | escape }}
        {{ product.price | money }}
      </a>
    {%- endfor -%}
  </div>
{%- endif -%}
```

The `predictive_search` object is empty everywhere except in this request. Opening the section in any other way shows nothing, and that is not a bug.

## 4. The script

```js
class PredictiveSearch extends HTMLElement {
  connectedCallback() {
    this.input = this.querySelector('input[type="search"]');
    this.list = this.querySelector('[role="listbox"]');
    this.status = this.querySelector('[data-status]');
    this.cache = new Map();
    this.input.addEventListener('input', () => this.schedule());
    this.input.addEventListener('keydown', (event) => this.onKeydown(event));
    this.addEventListener('focusout', (event) => {
      if (!this.contains(event.relatedTarget)) this.close();
    });
  }

  disconnectedCallback() {
    clearTimeout(this.timer);
    this.request?.abort();
  }

  schedule() {
    clearTimeout(this.timer);
    this.request?.abort();
    const term = this.input.value.trim();
    if (term.length < 2) return this.close();
    this.timer = setTimeout(() => this.search(term), 300);
  }

  async search(term) {
    if (this.blockedUntil > Date.now()) return;
    if (this.cache.has(term)) return this.open(this.cache.get(term));
    const request = new AbortController();
    this.request = request;
    const params = new URLSearchParams({
      q: term,
      section_id: 'predictive-search',
      'resources[type]': 'product,query',
      'resources[limit]': '6',
      'resources[limit_scope]': 'each',
    });
    try {
      const response = await fetch(`${this.dataset.url}?${params}`, {
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
      });
      if (response.status === 429) {
        const seconds = Number(response.headers.get('Retry-After')) || 30;
        this.blockedUntil = Date.now() + seconds * 1000;
      }
      if (!response.ok) return this.close();
      const page = new DOMParser().parseFromString(await response.text(), 'text/html');
      const results = page.querySelector('[data-results]');
      if (request.signal.aborted) return;
      if (!results) return this.close();
      this.cache.set(term, results.outerHTML);
      this.open(results.outerHTML);
    } catch {
      if (!request.signal.aborted) this.close();
    }
  }

  open(html) {
    this.list.innerHTML = html;
    this.active = -1;
    const count = Number(this.list.firstElementChild.dataset.count);
    this.status.textContent = String(count);
    this.list.hidden = count === 0;
    this.input.setAttribute('aria-expanded', String(count > 0));
    this.input.removeAttribute('aria-activedescendant');
  }

  close() {
    this.list.hidden = true;
    this.active = -1;
    this.input.setAttribute('aria-expanded', 'false');
    this.input.removeAttribute('aria-activedescendant');
  }

  onKeydown(event) {
    const options = [...this.list.querySelectorAll('[role="option"]')];
    if (event.key === 'Escape') return this.close();
    if (this.list.hidden || options.length === 0) return;
    if (event.key === 'Enter' && this.active >= 0) {
      event.preventDefault();
      options[this.active].click();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    this.active = (this.active + step + options.length) % options.length;
    options.forEach((option, index) => option.setAttribute('aria-selected', String(index === this.active)));
    options[this.active].scrollIntoView({ block: 'nearest' });
    this.input.setAttribute('aria-activedescendant', options[this.active].id);
  }
}

if (!customElements.get('predictive-search')) customElements.define('predictive-search', PredictiveSearch);
```

Replace the bare number in `status` with a translated sentence such as "6 results". Print the sentence in the section, so Liquid handles the language.

## 5. Traps

- **Old results win.** Clear the timer and abort the request on every key press, as above. A debounce alone does not stop a slow earlier answer.
- **Terms with `&` or `#`** break a URL built from strings. `URLSearchParams` encodes them.
- **Focus stays in the input.** The arrow keys move `aria-activedescendant`, not the focus, so the buyer can go on typing.
- **Enter with no choice** must open the full search page.
- **The full page shows different results.** Predictive search matches the beginning of words while the buyer types, and a suggested query can replace the typed term. Compare with the same term before calling it a bug.
- **A product never appears.** Check that it is active, on the Online Store channel, and not hidden from search by its SEO settings.
- **Images** at 120px are enough. Full-size images in a dropdown cost more than the search.

## 6. Prove it

Type fast, delete, and type again on a slow connection: the last term wins. Try one letter, a term with no result, a misspelled word, `a&b`, `<b>`, and a term in each language. Use only the keyboard, then a screen reader. Block the endpoint and confirm that Enter still opens the search page.

## Report

State which resources show and in what order, the languages tested and any that are not supported, the behaviour on error, and whether a search app is still active on the same input. Publishing needs the user's approval.
