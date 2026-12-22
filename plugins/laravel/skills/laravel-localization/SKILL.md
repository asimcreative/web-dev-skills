---
name: laravel-localization
description: Makes a Laravel app work in several languages, including locale detection, translation files, plural rules, dates, numbers, money, queued mail in the recipient's language and right-to-left layouts for Urdu and Arabic. Use when adding a language, when strings show as keys like messages.welcome, plurals are wrong, numbers keep English formatting, emails arrive in the wrong language, or an RTL page looks mirrored wrong. For Urdu typography and fonts use urdu-web-typography.
license: MIT
---

# Laravel localization

Translating strings is the easy part. Apps break on the rest: the locale is lost in queued jobs, plurals follow English rules, numbers ignore the locale, and right-to-left pages keep left-to-right spacing.

## 1. Collect facts

- Languages and their codes (`en`, `ur`, `ar`, `en_GB`), the default, and the fallback.
- How the locale is chosen: URL prefix, subdomain, user setting, browser header, or a switcher. For public pages that should be indexed, use the URL; search engines do not send cookies.
- Who translates, and in which format they work. Translators need files or an export, not Blade.
- Which content lives in the database (product names, pages). That needs a translation column or table, not language files.

## 2. Set the locale once per request

```php
public function handle(Request $request, Closure $next): Response
{
    $supported = config('app.supported_locales');
    $locale = $request->route('locale') ?? $request->user()?->locale ?? $request->getPreferredLanguage($supported);

    App::setLocale(in_array($locale, $supported, true) ? $locale : config('app.fallback_locale'));

    return $next($request);
}
```

Always check against the allow list. The translator rejects path characters, but an unknown code still produces a page full of raw keys. Changing the locale also sets Carbon's locale for dates.

## 3. Strings

- `php artisan lang:publish` creates `lang/` with the framework's validation and auth files.
- Short keys (`__('orders.paid')`) in PHP files suit structured apps; JSON files with the English text as key (`__('Order paid')`) suit many small strings. Do not mix them for one string, and do not name a JSON key the same as a PHP file name.
- A missing key shows the key itself. Find gaps by comparing key lists between locales in a test.
- Use placeholders, never concatenation: `__('Hello :name', ['name' => $user->name])`. Word order changes between languages.
- Package strings are overridden in `lang/vendor/{package}/{locale}`.

## 4. Plurals

`trans_choice()` picks forms by the CLDR-style rule of the current locale:

| Locale | Forms in order |
| --- | --- |
| English, Urdu | one, other (0 uses "other") |
| French | one, other (0 uses "one") |
| Arabic | zero, one, two, few, many, other |

Give exactly the number of forms the language needs. An Arabic string with only two forms returns the first form for 0, 2, 5 and 100 and the second for 1. For clear control write ranges: `'{0} No orders|{1} One order|[2,*] :count orders'`.

## 5. Dates, numbers and money

- Dates: `$date->translatedFormat('j F Y')` or `$date->isoFormat('LL')` follow the app locale. `format()` always prints English month names.
- Numbers: `Number::format()` and `Number::currency()` use their own default locale, not the app locale. Pass `locale:` or call `Number::useLocale(app()->getLocale())` in the locale middleware. Both need the `intl` extension.
- Store dates in UTC and show them in the user's time zone. Locale and time zone are separate settings.
- Do not translate numbers in data sent to APIs or CSV; format only for display.

## 6. Queued mail and notifications

A job runs later, in a worker with the default locale. Implement `HasLocalePreference` on the user model (`preferredLocale()` returns the stored locale) and Laravel sends notifications and mail in that locale. For anonymous recipients call `->locale('ur')` on the mailable or notification. Store the user's locale when they register.

## 7. Right-to-left

- Set `<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" dir="{{ in_array(app()->getLocale(), ['ar', 'ur', 'fa']) ? 'rtl' : 'ltr' }}">`.
- Use logical CSS (`margin-inline-start`, `padding-inline-end`, `text-align: start`) or Tailwind's `ms-`, `pe-` and `rtl:` variants, not `left` and `right`.
- Do not mirror icons that are not directional (search, phone), and do mirror arrows.
- Mixed text (an English product code inside Urdu) needs `<bdi>` or `dir="auto"` on user content.
- PDFs and emails need their own `dir` handling; see laravel-pdf-documents.

## 8. Prove it

Tests per locale: every key exists in each language, a page renders with no raw keys, plurals for 0, 1, 2, 5, 11 and 100, a queued notification uses the user's locale, and an RTL screenshot check of the main layout. Then have a native speaker read the main flows.

## Report

List locales and how each is chosen, files added, missing keys, plural forms checked, number and date formatting decisions, mail locale handling, RTL changes, and what still needs a native speaker's review.
