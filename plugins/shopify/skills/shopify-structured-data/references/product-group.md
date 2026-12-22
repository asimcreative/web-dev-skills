# ProductGroup markup for a product with variants

Render this once, in the main product section. It has no ratings, shipping or return data; add those only when they are real and visible on the page. For a product with `product.has_only_default_variant`, print a single `Product` with one `offers` object instead.

```liquid
{%- liquid
  assign base = request.origin
  assign currency = cart.currency.iso_code
-%}
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "ProductGroup",
  "@id": {{ base | append: product.url | append: '#product' | json }},
  "name": {{ product.title | json }},
  "description": {{ product.description | strip_html | strip_newlines | truncate: 4000 | json }},
  "url": {{ base | append: product.url | json }},
  {%- if product.vendor != blank %}
  "brand": { "@type": "Brand", "name": {{ product.vendor | json }} },
  {%- endif %}
  "productGroupID": {{ product.id | append: '' | json }},
  "variesBy": [
    {%- for option in product.options_with_values -%}
      {%- assign name = option.name | downcase -%}
      {%- case name -%}
        {%- when 'color', 'colour' -%}"https://schema.org/color"
        {%- when 'size' -%}"https://schema.org/size"
        {%- when 'material' -%}"https://schema.org/material"
        {%- else -%}{{ option.name | json }}
      {%- endcase -%}
      {%- unless forloop.last -%},{%- endunless -%}
    {%- endfor -%}
  ],
  "hasVariant": [
    {%- for variant in product.variants -%}
      {%- liquid
        assign picture = variant.image | default: product.featured_image
        assign gtin_length = variant.barcode | size
      -%}
      {
        "@type": "Product",
        "name": {{ product.title | append: ' ' | append: variant.title | json }},
        {%- if variant.sku != blank %}"sku": {{ variant.sku | json }},{% endif -%}
        {%- if gtin_length == 8 or gtin_length == 12 or gtin_length == 13 or gtin_length == 14 -%}
          "gtin": {{ variant.barcode | json }},
        {%- endif -%}
        {%- if picture -%}
          "image": {{ picture | image_url: width: 1200 | prepend: 'https:' | json }},
        {%- endif -%}
        "offers": {
          "@type": "Offer",
          "url": {{ base | append: variant.url | json }},
          "priceCurrency": {{ currency | json }},
          "price": {{ variant.price | divided_by: 100.0 | json }},
          "availability": "https://schema.org/{% if variant.available %}InStock{% else %}OutOfStock{% endif %}",
          "itemCondition": "https://schema.org/NewCondition"
        }
      }{%- unless forloop.last -%},{%- endunless -%}
    {%- endfor -%}
  ]
}
</script>
```

The `gtin` line checks only the length. If barcodes in this store are internal codes, remove it, because a wrong GTIN is worse than none.
