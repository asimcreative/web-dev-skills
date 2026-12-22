---
name: shopify-markets-setup
description: Sets up Shopify Markets for selling in several countries, covering market structure, local currency, prices, domains or subfolders, languages, duties, redirection and hreflang. Use when foreign customers see the wrong currency or cannot check out, when prices change at checkout, when a product gives 404 in one country only, when hreflang errors appear, or before adding a country, currency or language. For translating the theme and right-to-left layout use shopify-translations-rtl.
license: MIT
---

# Shopify Markets setup

Turning on countries is one click. Selling to them needs five things that agree with each other: a market, a shipping rate, a payment method, a price and a tax rule. When one is missing, customers can browse but not buy, and nobody gets an error.

## 1. Check what the store can do

| Question | Why it decides the plan |
| --- | --- |
| Is Shopify Payments (or Adyen) active? | Without it customers can't pay in their own currency. Everyone pays in the store currency. Many countries, Pakistan among them at the time of writing, do not have Shopify Payments. Check the current list |
| Which plan? | Theme changes per market need Grow or higher. Separate business entities need Plus. Languages are limited to 20, or 30 on Plus |
| Is there a custom domain? | International subfolders and domains can't be built on `myshopify.com` |
| Which countries have shipping rates? | A country without a rate can't be activated in a market |
| Where is the stock, and who pays duty? | Decides delivery promise, duty collection and returns |
| Who answers customers in that language? | A translated store with untranslated support causes returns |

Look at orders and traffic by country for the last 12 months. Open the countries with proven demand, not all of them.

## 2. Draw the structure

- Put countries in one market only when they share price, currency rule, range and language. "Europe" with one price is fine. "Rest of world" with different taxes is not.
- Use a parent market with submarkets for small differences. A submarket inherits everything that you do not override, so check after each change to the parent.
- Choose the **backup region** on purpose, under **Settings > General**. Visitors who match no market see its currency and language, and cannot check out. It also decides the `x-default` address for search engines.
- Every country you want to sell to must be in an active market.

## 3. Choose the URLs

| Structure | Example | Choose when |
| --- | --- | --- |
| Subfolders | `store.com/en-ca`, `store.com/fr` | Default for most stores. Shares the strength of one domain |
| Subdomains | `ca.store.com` | Teams or systems need separation |
| Country domains | `store.ca` | A strong local brand, with budget for each domain |
| No separate URL | One address, currency by visitor | Currency differs but text and range do not |

- With one shared address, search engines index only one version. Other prices and languages stay invisible to them.
- A folder with only a language (`/fr`) exists on the primary market only. Other markets use language and country (`/fr-ca`).
- Changing the structure later moves every URL of that market. Decide before ads and links exist.
- Shopify prints `hreflang` and self-referencing canonicals by itself. If an app or the theme also prints them, remove one. The switch is in **Online Store > Preferences**.

## 4. Prices

1. Pick per market: automatic conversion, conversion with a percentage, or fixed prices.
2. Turn on rounding for converted prices, or customers see `17.43`.
3. Use fixed prices for the best sellers and for any market where the rate moves a lot. A fixed price does not follow the rate, so note who reviews it and when.
4. Decide whether prices include tax per region. European customers expect tax inside the price.
5. Fixed amount discounts are created in the store currency and converted. "10 off" is an odd number elsewhere. Prefer percentages for international campaigns.
6. Free shipping limits need a sensible value per market.

At checkout the shipping address decides the currency, so a gift sent abroad can change the total. That is expected behaviour.

## 5. Theme and content

The theme needs a country and language selector. Shopify's own themes have one in the header or footer settings. In a custom theme, use the localization form:

```liquid
{%- if localization.available_countries.size > 1 -%}
  {%- form 'localization', id: 'country-form' -%}
    <label for="country">{{ 'localization.country_label' | t }}</label>
    <select id="country" name="country_code" autocomplete="country">
      {%- for country in localization.available_countries -%}
        <option value="{{ country.iso_code }}" {% if country.iso_code == localization.country.iso_code %}selected{% endif %}>
          {{ country.name }} ({{ country.currency.iso_code }} {{ country.currency.symbol }})
        </option>
      {%- endfor -%}
    </select>
    <button type="submit">{{ 'localization.update' | t }}</button>
  {%- endform -%}
{%- endif -%}
```

- Every link and fetch call must use `routes` or `window.Shopify.routes.root`. A hard-coded `/cart/add.js` or `/collections/sale` drops the visitor out of `/en-ca`.
- Never cache a price or a rendered section in the browser without the country in the key.
- Automatic redirection is in **Online Store > Preferences**. Keep the selector as well, because travellers and VPN users land in the wrong place. Visitors from the EU on a domain such as `.de` are not redirected automatically.

## 6. Traps

- **A product gives 404 in one country only.** Its catalog for that market leaves it out. This is by design; links in campaigns must fit the market.
- **Prices switch to the store currency at checkout.** An app converts prices on the page only, or the customer picked a gateway that does not support the currency. Remove converter apps.
- **Upsell apps after payment** work only in the store's own currency.
- **Reports are in the store currency.** Do not compare them with fixed local prices without the rate.
- **Test from your own country proves little.** Use the checkout preview in Markets and the selector.
- **Marketing pixels and product feeds** need the local currency and URL. A feed with the main market's prices gets products rejected.
- **Legal needs differ:** price reduction rules, product safety contacts, language and returns. Name them to the user as questions for an adviser. Do not decide them.

## 7. Test each market

For one normal product, one fixed price product, one excluded product and one discount code:

1. Open the market's URL in a private window, and switch by selector as well.
2. Compare the price on the collection, product, cart and checkout pages.
3. Enter a real local address. Check rates, duties, taxes and the payment methods offered.
4. Place a test order and read the confirmation email: currency, language, tax lines.
5. Check the `hreflang` set on one page. Each version must list all the others and itself.

## Report

Give a table with one row per market: countries, URL, currency and price rule, languages, shipping, payment methods, tax and duty setting, and test result. List the open legal or tax questions. Get approval before activating a market, changing live prices or the domain structure, or switching on automatic redirection.
