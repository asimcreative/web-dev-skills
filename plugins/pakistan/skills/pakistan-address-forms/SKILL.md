---
name: pakistan-address-forms
description: Designs address fields that work for Pakistani deliveries, with provinces, cities, areas and landmarks, for checkouts and registration forms. Use when a checkout asks for ZIP code and state, when couriers reject the city name, when parcels return for an incomplete address, when FATA still appears in the province list, or when a customer's town is missing from the dropdown.
license: MIT
---

# Pakistan address forms

A form copied from an American template asks for things people do not know (postal code) and skips what the rider needs (area, landmark, second phone). The parcel then comes back, and the shop pays both ways.

## 1. The fields

| Field | Required | Why |
| --- | --- | --- |
| Full name | Yes | One field. Many people have one name, or use the father's name as the last name |
| Mobile | Yes | The rider will call. Normalise it to one format |
| Second phone | No | Useful when the first is off on delivery day |
| Province or territory | Yes | Tax and courier zones |
| City or town | Yes | Must map to a courier city |
| Area, sector or society | Yes in large cities | "DHA Phase 5", "Gulshan-e-Iqbal Block 13", "G-11/3" |
| House, street, floor | Yes | Free text, two lines |
| Nearest landmark | No, but shown | "Opposite Al-Fatah", "near Jamia Masjid" |
| Postal code | No | 5 digits. Few people know theirs, and a required one is filled with `00000` |

For villages the useful parts are village (chak or goth), tehsil, district and post office. Do not force a house number and street. Accept Urdu text in every free field, and check that the courier label prints it.

## 2. Provinces and territories

| Name | ISO 3166-2 |
| --- | --- |
| Punjab | PK-PB |
| Sindh | PK-SD |
| Khyber Pakhtunkhwa | PK-KP |
| Balochistan | PK-BA |
| Islamabad Capital Territory | PK-IS |
| Gilgit-Baltistan | PK-GB |
| Azad Jammu and Kashmir | PK-JK |

- The former FATA merged into Khyber Pakhtunkhwa in 2018, but WooCommerce still lists it as `TA`. Remove it from new checkouts and keep it readable on old orders.
- "KPK" and "NWFP" are common in old data. Map them to `KP`.
- Islamabad is not in Punjab. Label the field "Province or territory" so its customers are not stuck.

```php
add_filter('woocommerce_states', static function (array $states): array {
    unset($states['PK']['TA']);

    return $states;
});

add_filter('woocommerce_get_country_locale', static function (array $locale): array {
    $locale['PK']['postcode'] = array_merge($locale['PK']['postcode'] ?? [], ['required' => false]);
    $locale['PK']['state'] = array_merge($locale['PK']['state'] ?? [], ['label' => 'Province or territory', 'required' => true]);
    $locale['PK']['city'] = array_merge($locale['PK']['city'] ?? [], ['label' => 'City or town']);

    return $locale;
});
```

Move old customers saved with `TA` to `KP` first, or their next checkout fails validation. Test the classic checkout and the block checkout, because they render these fields differently.

## 3. The city list

No public list is complete, and each courier has its own spelling and codes. Keep three separate things:

1. **Your cities**: ID, English name, Urdu name, province. Start from a maintained dataset and let staff add to it.
2. **Courier mapping**: your city ID, courier, courier city code, cash on delivery allowed, last checked date.
3. **What the customer typed**, unchanged, on the order.

```sql
CREATE TABLE courier_cities (
  courier VARCHAR(30) NOT NULL,
  city_id INT UNSIGNED NOT NULL,
  courier_code VARCHAR(60) NOT NULL,
  cod_allowed TINYINT(1) NOT NULL DEFAULT 1,
  checked_at DATE NOT NULL,
  PRIMARY KEY (courier, city_id)
);
```

Rules that prevent failed bookings:

- Send the courier's code from the mapping. Never send the customer's text.
- Import the courier's own city list on a schedule, and report cities that vanished.
- Offer "My town is not listed" with a text box. Hold such an order for staff. A closed dropdown makes people pick the nearest big city, and the parcel goes to the wrong branch.
- Several towns share a name in different provinces. Always show the province beside the result.

## 4. Behaviour of the form

- Use a searchable input for more than about 30 cities. A native `<datalist>` works without a library.
- Search English and Urdu names and common spellings: Faisalabad and Lyallpur, Bahawalpur and Bhawalpur, Dera Ismail Khan and D.I. Khan.
- Do not clear the area and street when the province changes. Clear only the city.
- Use the right `autocomplete` values: `name`, `tel`, `address-level1` (province), `address-level2` (city), `address-line1`, `address-line2`, `postal-code`.
- Validate on the server that the city belongs to the province.
- Warn about a short address, do not block it. "Your address looks short. Add a house number or landmark so the rider can find you" fixes most cases.

Suspicious but not certain: fewer than 3 words, the city name repeated as the address, no letters at all. Send these to a confirmation call.

## 5. The label

Print in this order: name, both phones, house and street, area, landmark, **city in large type**, province, cash amount. Set the maximum length from the courier's API document and shorten the landmark first. Silent truncation in the API usually cuts the area.

## 6. Prove it

Place test orders with: a DHA address in Karachi, an Islamabad sector, a village with tehsil and district, a town not in the list, an address written in Urdu, and no postal code. For each one check the saved order, the label and the payload sent to the courier sandbox.

Then measure what matters: returns marked "incomplete address" or "consignee not found" before and after the change. Take the numbers from the courier's report.

## Report

List the final fields, the source and date of the city list, unmapped cities, how old values (`TA`, "KPK", free text) were handled, and test results. Ask before you rewrite saved customer addresses, and before you change a live checkout.
