# Google rich result types: current and retired

Checked against the Google Search Central gallery and changelog in December 2026. Types come and go, so confirm on `https://developers.google.com/search/docs/appearance/structured-data/search-gallery` before building.

## In the gallery

| Type | Fits | Note |
| --- | --- | --- |
| Article, NewsArticle, BlogPosting | News, posts | No required properties; `headline`, `image`, dates and `author` recommended |
| BreadcrumbList | Any page below the home page | At least two items; shown on desktop only |
| Product | Product pages | Product snippet or merchant listing, see SKILL.md |
| ProductGroup | Products with variants | Each variant needs a unique ID and a URL that preselects it |
| Organization, OnlineStore | Home or about page | Also holds return, shipping and loyalty policies |
| LocalBusiness and subtypes | One page per location | `name` and `address` required |
| Review, AggregateRating | Nested in a supported item | Not for the site's own business |
| Event | One page per event | Physical venue and open to the public; online-only events are not eligible |
| JobPosting | One page per live vacancy | Remove or expire when filled |
| Recipe | Recipes | |
| VideoObject | Page built around the video | `name`, `thumbnailUrl`, `uploadDate` required |
| QAPage | Pages where users post answers to one question | Not for a company FAQ |
| DiscussionForumPosting, ProfilePage | Forums, creator pages | |
| SoftwareApplication | App pages | |
| Course list | At least a list of courses from one provider | "Course info" is a different, retired feature |
| Education Q&A, Math solver | Education sites | |
| EmployerAggregateRating | Job sites that rate employers | |
| Movie, Carousel | Lists of supported items | |
| VacationRental | Rental listings | Check eligibility first |
| Paywalled content | Subscription articles | Keeps a paywall from looking like cloaking |
| Speakable, image metadata | News, images | Narrow use |

`Dataset` is read by Google Dataset Search only, not by normal search results.

## Retired from Google Search

| Type or feature | Status |
| --- | --- |
| FAQPage rich result | Not shown since 7 May 2026, for all sites |
| HowTo rich result | Removed in 2023 |
| Sitelinks search box (`SearchAction` on `WebSite`) | Removed November 2024 |
| Course info, estimated salary, learning video, special announcement, vehicle listing | Documentation removed September 2025 |
| ClaimReview (fact check) | Phase-out announced June 2025 |
| Practice problem | Removed January 2026 |

`WebSite` with `name` is still useful for the site name shown in results. The schema.org vocabulary itself keeps all these types, and other consumers may read them; only the Google feature is gone.
