---
name: woocommerce-tax-setup
description: Configures and debugs WooCommerce taxes, including tax-inclusive prices, rates by country, state or postcode, shipping tax, display settings and one-cent rounding differences. Use when tax is zero or doubled at checkout, prices change after the customer enters an address, totals differ from accounting by 0.01, or a store must switch between prices with and without VAT, GST or sales tax. Does not decide what is taxable, which needs an accountant.
license: MIT
---

# WooCommerce tax setup

WooCommerce applies the rates it is given, exactly. Wrong tax nearly always comes from an unanswered question ("are these prices with tax?") or from one of five settings that change the result without an error.

## 1. Questions for the owner and the accountant

Do not guess any of these, and do not state tax law to the user as fact:

- Where is the business registered for tax, and where does it sell?
- Are the prices in the catalogue with or without tax?
- Which products have a reduced or zero rate, and is shipping taxed?
- Must a foreign customer pay the same shelf price, or the net price plus their own tax?
- Are there tax-exempt customers, and what proof is kept?
- Does the law require a certain invoice, or live reporting to a tax office? WooCommerce core does neither.

For many regions (all US states, EU cross-border sales), hand-kept rate tables go out of date. Recommend an automated tax service, and use this skill to check its results.

## 2. The settings that change results

```bash
wp option get woocommerce_calc_taxes
wp option get woocommerce_prices_include_tax
wp option get woocommerce_tax_based_on
wp option get woocommerce_shipping_tax_class
wp option get woocommerce_tax_round_at_subtotal
wp option get woocommerce_tax_display_shop
wp option get woocommerce_tax_display_cart
wp option get woocommerce_default_customer_address
```

| Setting | Effect to know |
| --- | --- |
| Prices entered with tax | Says what your numbers mean. Switching it **does not convert** existing prices |
| Calculate based on | Shipping, billing or shop address. "Shipping" is the default |
| Default customer location | Without an address, guests see tax for this place or no tax |
| Shipping tax class | "Based on cart items" follows the goods |
| Display in shop and in cart | Display only. Different values confuse customers |
| Round at subtotal | Rounds once per order instead of once per line |

## 3. Enter the rates correctly

- For one address, WooCommerce takes **one matching rate per priority**. Two rates that should both apply, such as federal and provincial, need different priorities. Two rates with the same priority never add up.
- "Compound" means tax on top of tax. Leave it off unless the accountant asks for it.
- Rows with a postcode or city are more specific, so keep them above general rows.
- Country codes are two letters (`GB`, not `UK`). State codes must match WooCommerce's own list.
- Each tax class (standard, reduced, zero) has its **own table**. A product in "Reduced rate" with an empty table pays no tax at all.
- "Zero rate" and "not taxable" are different. Zero-rated sales appear in tax reports; non-taxable ones do not.
- Export the table as CSV before every change. The "Delete WooCommerce tax rates" tool has no undo.

## 4. "The price changes when the customer enters an address"

With tax-inclusive prices, WooCommerce by default removes the shop's own tax and adds the customer's. An item of 120 with 20% tax at home becomes 100 abroad when no foreign rate exists. If the owner wants one shelf price everywhere:

```php
add_filter( 'woocommerce_adjust_non_base_location_prices', '__return_false' );
```

Then the gross price stays 120 for all, and the shop earns a different net amount in each country. This is a business decision. Show the owner both results with their own numbers.

If an exporter should charge no tax abroad **and** keep 120 as the price, combine the filter with no rate for that country, and check the net amount in the order.

## 5. Differences of 0.01

Work through one real order with a calculator before touching anything:

1. Three lines of 3.33 with 20% tax: per line 0.67 x 3 = 2.01; on the subtotal 9.99 x 20% = 2.00. Both are correct, under different rules.
2. Ask which rule the accounting system uses, then set "Round tax at subtotal level" to match it.
3. If prices are entered with tax, keep them that way. Converting 9.99 to 8.325 and rounding to 8.33 gives 10.00 at the till.
4. When sending orders to accounting, send the tax amounts that WooCommerce stored. Never let the other system calculate again from the net price.
5. Keep two price decimals, unless the currency has none. Extra decimals hide the error and move it to the payment gateway.

## 6. When tax is missing or wrong

| Symptom | Check |
| --- | --- |
| No tax for anyone | Taxes enabled, product "Taxable", rate row for that country, class table not empty |
| No tax until checkout | Default customer location is "No location" |
| Right on goods, none on shipping | "Shipping" box on the rate row, and the method's own tax status |
| Tax charged twice | Prices contain tax, but the setting says they do not |
| Old rate still used | Existing orders keep their rate. In carts, clear caches and reload |
| Wrong only for some postcodes | Row order, ranges, postcode format in the address |
| Fee or discount changes tax oddly | Negative fees always spread tax over the items; use a coupon |
| Exempt customer still pays | `WC()->customer->set_is_vat_exempt( true )` must run on each request before totals |

To see which rates match, run this with a real address:

```php
print_r( WC_Tax::find_rates( array(
	'country'   => 'PK',
	'state'     => 'SD',
	'postcode'  => '75500',
	'city'      => 'KARACHI',
	'tax_class' => '',
) ) );
```

## 7. Switching an existing store

Changing from "without tax" to "with tax" needs new prices for every product and variation, including sale prices, coupons with fixed amounts, shipping costs and minimum spends. Do it on a copy, export prices before and after, and compare ten products by hand. Plan the switch for the start of an accounting period. Old orders stay as they were.

## Report

Give a table of test orders (home, another state, abroad, reduced class, with coupon, with shipping) with net, tax and gross against the accountant's figures. List the answers still missing, and say plainly that the rates need the accountant's confirmation. Changing rates or price settings on the live store needs approval.
