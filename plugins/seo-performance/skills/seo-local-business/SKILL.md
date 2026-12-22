---
name: seo-local-business
description: Sets up the website side of local search for a business with premises or a service area, with location pages, consistent name, address and phone, LocalBusiness markup and a Google Business Profile that follows the rules. Use when a shop, clinic, restaurant or trade business wants to show in local results or on maps, for multi-location store pages, "near me" searches, suspended profiles, or city pages that do not rank.
license: MIT
---

# Local business pages and profile

Local visibility depends on the business profile at least as much as on the website. The usual damage comes from shortcuts that break the profile rules: a virtual office, keywords in the business name, one page per nearby town with the same text. These lead to suspension or to pages that never rank.

## 1. Collect the facts

- Legal and real-world trading name, exactly as on the sign.
- Each location: full address, phone that reaches that location, opening hours, holiday hours.
- Storefront, service-area business (visits customers, no customers on site), or both.
- Main services, in the words customers use.
- Who controls the Business Profile login. Many small businesses have lost access to an old agency account. Recover that before anything else.

Ask for proof where something is unusual: a staffed office in a shared building, a name with "Ltd" or a symbol on the sign.

## 2. Profile rules that cause suspensions

These are Google Business Profile guidelines. Explain them before the user asks you to break one.

- **Name:** exactly the real-world name. No city, service words, taglines or phone numbers added. "Harlow Heating", not "Harlow Heating Boiler Repair Leeds 24/7".
- **Address:** a real place with permanent signage where staff meet customers in opening hours. No P.O. boxes, virtual offices, or unstaffed co-working desks.
- **Service-area businesses** hide their address and set a service area, generally within about two hours' drive.
- **One profile per location.** Duplicates and second profiles for the same place are removed.
- **Categories:** the fewest that describe the core business. The primary category matters most.
- **Reviews:** asking all customers is fine. Offering discounts or gifts for reviews, asking only happy customers, or writing reviews is not, and reviews can be removed.
- Phone and website must belong to the business itself. Use a local number where possible.

Changing the name or address can trigger verification again. Plan it, do not do it casually.

## 3. Website: one strong page per location

Each real location gets its own page, linked from a "locations" hub and from the footer or menu:

- Name, address and phone as text, identical to the profile (same abbreviations, same number format).
- Opening hours, including holiday hours, kept in one place in the CMS so the page and the markup cannot disagree.
- An embedded map or directions link, parking and access notes, photos of the actual site and staff.
- What is specific to this location: services offered here, staff, local reviews, local news.
- A clear action: call, book, directions.

Link the profile's website field to this location page, not to the home page, when there are several locations.

## 4. Service areas and city pages

Pages for towns you serve but have no premises in are where most local sites go wrong. A page is worth having only if it holds content a customer from that town would need: jobs done there, local rules or prices, travel time, testimonials from there. Pages that differ only by the town name are doorway pages under Google's spam policies, and they tend not to rank anyway.

Start with a few real ones for the main areas. Add more only when you have something specific to say.

## 5. Markup

Add `LocalBusiness`, using the most specific subtype (`Dentist`, `Plumber`, `Restaurant`), on each location page:

```json
{
  "@context": "https://schema.org",
  "@type": "Plumber",
  "@id": "https://www.example.com/locations/leeds/#business",
  "name": "Harlow Heating",
  "url": "https://www.example.com/locations/leeds/",
  "telephone": "+44 113 496 0000",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "12 Kirkgate",
    "addressLocality": "Leeds",
    "postalCode": "LS1 6BY",
    "addressCountry": "GB"
  },
  "geo": { "@type": "GeoCoordinates", "latitude": 53.79721, "longitude": -1.54036 },
  "openingHoursSpecification": [
    { "@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], "opens": "08:00", "closes": "17:30" }
  ]
}
```

- Generate it from the same data as the visible page.
- Coordinates need at least five decimal places.
- Do not add `aggregateRating` or reviews about your own business. Self-serving review markup on `LocalBusiness` or `Organization` pages is not eligible for stars, even from an embedded review widget.
- Seasonal closures use `validFrom` and `validThrough` on the hours.

## 6. Consistency elsewhere

Search the business name and phone number and list the directories, maps and social profiles that show it. Fix old addresses and numbers there, starting with the ones that rank for the name. Consistency matters more than the number of listings.

## 7. What the website cannot fix

Local ranking is based mostly on relevance, distance and prominence. A business far from the searcher, or with few reviews compared with competitors, will not overtake them through page changes. Say so plainly, and point at what helps: complete and accurate profile, real photos, steady reviews with replies, and a useful location page.

## Report

Deliver the location data table (name, address, phone, hours, profile URL, page URL), the pages and markup added, a list of profile problems found with the rule each one breaks, and the directories still showing old data. Profile edits, review requests to customers and anything that changes the business name or address need the owner's approval. Do not create, claim or edit a profile without access given by the owner.
