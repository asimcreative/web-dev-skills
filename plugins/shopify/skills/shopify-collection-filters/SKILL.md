---
name: shopify-collection-filters
description: Builds Shopify storefront filtering, sorting and pagination for collection and search pages from the native filters set up in Search and Discovery. Use when filters do not appear, a metafield filter is missing, the price filter sends wrong values, filters reset the sort order, page 2 shows the wrong products, the product count looks wrong, or filtering reloads the whole page. Not for building a custom search engine.
license: MIT
---

# Shopify collection filters

The theme does not decide which filters exist. The merchant does, in the Search and Discovery settings, and Shopify sends them to the theme. Most "missing filter" bugs are settings or data, and most "wrong result" bugs are URL parameters that the script lost.

## 1. Learn the facts first

- Which filters are set up, and on which collections are they expected? Open the filter settings before reading code.
- How many products are in the collection? Above 5,000 products, a collection returns no filters at all. Smaller, focused collections are then the only fix.
- Which metafields should be filters? Only some types can be: single line text, integer, decimal, boolean, metaobject reference, and the list form of single line text and metaobject reference.
- Are filter values clean? "Blue", "blue " and "Navy blue" become three values. That is a data job, not a theme job.
- Is a filter app active? It replaces the native data, and this skill then does not apply.

## 2. Know the URL

The URL is the state. Keep it readable and complete:

| Part | Example |
|---|---|
| Option | `filter.v.option.color=Blue` |
| Availability | `filter.v.availability=1` |
| Price | `filter.v.price.gte=20&filter.v.price.lte=50` |
| Product type, vendor | `filter.p.product_type=Shirts`, `filter.p.vendor=Acme` |
| Product metafield | `filter.p.m.custom.material=Cotton` |
| Sort | `sort_by=price-ascending` |
| Page | `page=2` |
| Search term | `q=shirt` |

Values of one filter are joined with OR, and different filters with AND. Use the `param_name` and `url_to_add` values from Liquid. Never build parameter names yourself.

## 3. Render the form

```liquid
{%- liquid
  if template.name == 'search'
    assign results = search
  else
    assign results = collection
  endif
  assign sort_by = results.sort_by | default: results.default_sort_by
-%}

<form id="filters-{{ section.id }}" data-filters action="{{ request.path }}" method="get">
  {%- if template.name == 'search' -%}
    <input type="hidden" name="q" value="{{ search.terms | escape }}">
  {%- endif -%}

  {%- for filter in results.filters -%}
    <fieldset>
      <legend>{{ filter.label | escape }}</legend>
      {%- case filter.type -%}
        {%- when 'list', 'boolean' -%}
          {%- for value in filter.values -%}
            {%- assign input_id = section.id | append: '-' | append: filter.param_name | handle | append: '-' | append: forloop.index -%}
            <input
              type="checkbox"
              id="{{ input_id }}"
              name="{{ value.param_name }}"
              value="{{ value.value | escape }}"
              {% if value.active %}checked{% endif %}
              {% if value.count == 0 and value.active == false %}disabled{% endif %}
            >
            <label for="{{ input_id }}">{{ value.label | escape }} ({{ value.count }})</label>
          {%- endfor -%}
        {%- when 'price_range' -%}
          <label>
            {{ 'products.facets.from' | t }}
            <input type="number" min="0" step="0.01" name="{{ filter.min_value.param_name }}"
              value="{% if filter.min_value.value %}{{ filter.min_value.value | divided_by: 100.0 }}{% endif %}">
          </label>
          <label>
            {{ 'products.facets.to' | t }}
            <input type="number" min="0" step="0.01" name="{{ filter.max_value.param_name }}"
              value="{% if filter.max_value.value %}{{ filter.max_value.value | divided_by: 100.0 }}{% endif %}"
              placeholder="{{ filter.range_max | divided_by: 100.0 }}">
          </label>
      {%- endcase -%}
    </fieldset>
  {%- endfor -%}

  <label for="sort-{{ section.id }}">{{ 'products.facets.sort_by_label' | t }}</label>
  <select id="sort-{{ section.id }}" name="sort_by">
    {%- for option in results.sort_options -%}
      <option value="{{ option.value | escape }}" {% if option.value == sort_by %}selected{% endif %}>{{ option.name | escape }}</option>
    {%- endfor -%}
  </select>

  <button type="submit">{{ 'products.facets.apply' | t }}</button>
</form>
```

- Money values are in minor units, so divide by `100.0`. The common `money_without_currency | replace: ',', ''` turns "12,50" into 1250 in stores that write a comma for decimals. The price parameter expects the shop's main currency. Test a second currency before claiming that the price filter works there.
- Show active filters as links with `value.url_to_remove`, and `filter.url_to_remove` for the price range. Add a "Clear all" link that keeps `sort_by` and `q`.
- `filter.presentation` can be `swatch` or `image`. Then print `value.swatch` or `value.image` next to the label, never instead of it.
- With a variant filter such as colour, `product.featured_media` and `product.url` point to the matching variant. Use them in the card, or the red filter shows blue images.
- `results.products_count` is the count after filtering. `all_products_count` ignores filters.

## 4. Paginate

Wrap the grid in `{% paginate collection.products by 24 %}` and print the links from the `paginate` object, which keep the filter parameters. Do not offer more than 50 per page. Deep pages stop after 25,000 products, so "load more" without filters on a huge collection eventually ends.

## 5. Update without a reload

The form works without JavaScript. Then add this:

```js
let request;

async function applyFilters(form) {
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(form)) {
    if (String(value).trim() !== '') params.append(key, value);
  }
  params.delete('page');

  request?.abort();
  request = new AbortController();
  const signal = request.signal;
  const sectionId = form.closest('[id^="shopify-section-"]').id.replace('shopify-section-', '');
  const query = params.toString();

  try {
    const response = await fetch(`${window.location.pathname}?${query}&section_id=${encodeURIComponent(sectionId)}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const html = await response.text();
    if (signal.aborted) return;
    const fresh = new DOMParser().parseFromString(html, 'text/html');
    document.getElementById(`shopify-section-${sectionId}`).innerHTML = fresh.body.firstElementChild.innerHTML;
    const url = `${window.location.pathname}${query ? `?${query}` : ''}`;
    window.history.pushState({}, '', url);
  } catch (error) {
    if (!signal.aborted) window.location.assign(`${window.location.pathname}?${query}`);
  }
}

document.addEventListener('change', (event) => {
  if (event.target.form?.matches('[data-filters]')) applyFilters(event.target.form);
});
window.addEventListener('popstate', () => window.location.reload());
```

- Empty fields are dropped. An empty `filter.v.price.gte=` can return an error page or no products.
- `page` is dropped on every change, so the buyer does not land on page 4 of a smaller list.
- The new HTML replaces the form. The listener sits on `document` and reads the form from the event, so it keeps working after each update.
- Move focus back to the control the buyer used, and announce the new count in a `role="status"` element.
- Debounce price inputs. Do not run a request for every digit.

## 6. Prove it

1. Each filter type, two values of one filter, and two filters together.
2. Price on a store with a comma decimal format, and in a second currency.
3. Sort, then filter: the sort stays. Page 3, then filter: back to page 1.
4. Back and forward buttons. Reload a filtered URL. Share it in a private window.
5. Search page: the term stays when filters change.
6. A collection where no product matches: a helpful empty state with a clear link.
7. Keyboard only, and a phone with the filter drawer.

## Report

List the filters found per collection, filters the merchant asked for but which cannot work and why (type, size, data), the URL format, and what was tested. Changes to filter settings or product data in the admin are for the user to approve.
