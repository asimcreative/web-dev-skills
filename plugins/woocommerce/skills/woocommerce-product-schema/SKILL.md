---
name: woocommerce-product-schema
description: Checks and fixes Product structured data (JSON-LD) on WooCommerce product pages so that it is valid, matches the visible page and appears only once. Use when Search Console reports "Missing field offers", "Missing field price", "Either offers, review or aggregateRating should be specified", invalid priceValidUntil, duplicate Product items, or when merchant listing details such as GTIN, brand, shipping or returns are missing. For site-wide schema like Organization, use a general schema skill.
license: MIT
---

# WooCommerce product schema

The two common faults are two Product items on one page (WooCommerce plus an SEO plugin or the theme) and data that disagrees with the page, such as an old sale price. Search engines may ignore both, so fix duplicates before adding fields.

## 1. See what the page really outputs

Fetch the HTML as a visitor and list every JSON-LD block:

```bash
curl -s https://shop.example.com/product/blue-shirt/ | python3 -c "import re,sys,json; [print(json.dumps(json.loads(b),indent=1)[:600],'\n---') for b in re.findall(r'<script type=\"application/ld\+json\"[^>]*>(.*?)</script>',sys.stdin.read(),re.S)]"
```

Then test the URL with the Rich Results Test and the Schema Markup Validator. Note who outputs each block: WooCommerce prints its markup in the footer; SEO plugins and themes usually in the head.

## 2. Pick one source

| Situation | Choice |
| --- | --- |
| No SEO plugin with product schema | Keep WooCommerce's markup and extend it |
| SEO plugin outputs a full Product | Turn off WooCommerce's Product, keep one |
| Theme hardcodes schema | Remove it from the theme; it never updates with prices |

To remove WooCommerce's Product markup:

```php
add_filter( 'woocommerce_structured_data_product', '__return_empty_array', PHP_INT_MAX );
```

Check afterwards that breadcrumbs are not duplicated as well.

## 3. What WooCommerce already includes

On current versions the Product item includes name, URL, description, image, SKU, GTIN, MPN, brand (with the Brands feature), offers with price specifications, availability, seller, review and rating data. A variable product gives an `AggregateOffer` with low and high price; a link to a chosen variation gives a single `Offer`. Read the output of the store's own version instead of trusting this list.

## 4. Fix the fields search engines check

| Issue | Cause and fix |
| --- | --- |
| No markup at all | Price empty. WooCommerce outputs nothing without an offer, rating or review |
| `priceValidUntil` in the past | A sale end date that passed. Remove expired sale dates; without one, WooCommerce uses 31 December of next year |
| Price differs from the page | Cached page, currency switcher, or role prices. The markup must show what a visitor sees |
| No GTIN or brand | Fill the core GTIN and MPN fields and use Brands, not custom meta |
| Merchant listing wants an `Offer`, page has `AggregateOffer` | Variable product. Google's merchant listing rules expect single offers; consider linking variation URLs, and check current docs |
| Missing shipping or returns | Add them at organisation level in Merchant Center or site-wide markup, or per product as below |
| Review warnings | Only real reviews visible on the page may be marked up. Never add ratings that are not shown |

To add fields, extend the offer:

```php
add_filter( 'woocommerce_structured_data_product_offer', static function ( $offer, $product ) {
	$offer['itemCondition'] = 'https://schema.org/NewCondition';
	$offer['hasMerchantReturnPolicy'] = array(
		'@type'                => 'MerchantReturnPolicy',
		'applicableCountry'    => 'PK',
		'returnPolicyCategory' => 'https://schema.org/MerchantReturnFiniteReturnWindow',
		'merchantReturnDays'   => 7,
		'returnMethod'         => 'https://schema.org/ReturnByMail',
		'returnFees'           => 'https://schema.org/FreeReturn',
	);
	return $offer;
}, 10, 2 );
```

Only write what is true of the shop's policy, and keep it the same as the returns page. Check Google's current product and merchant listing documentation for which properties are required or recommended, because these lists change. Sale prices are a known moving area: WooCommerce marks the regular price with a price type, so compare with the current docs before changing it.

## 5. Variations and images

- Each image needs to be crawlable and large enough. Very small thumbnails as the main image cause warnings.
- If the store links to variation URLs (`?attribute_pa_color=blue`), check that the canonical tag and the markup agree on which page is the main one.
- Out-of-stock products should say so with `availability`, not disappear from the markup.

## Traps

- Schema added through a tag manager is not always seen and is hard to keep in step with prices.
- A currency switcher that changes prices with JavaScript leaves the markup in the base currency, which is fine only if the base price is also visible.
- Caching keeps old prices in the markup. Clear the product's cache after price changes.

## Prove it

Retest five products: simple, on sale, variable, out of stock and one with reviews. Each must show exactly one Product item, with valid price, currency and availability that match the page. After deploy, watch the Search Console reports; they update over days, not minutes.

## Report

List the sources found, which one was kept, the fields added, test results per product type and anything that needs a business decision (return policy, shipping rates). Changing live markup is low risk, but get approval before removing an SEO plugin's features.
