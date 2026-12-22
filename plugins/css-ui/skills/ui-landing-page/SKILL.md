---
name: ui-landing-page
description: Plans and builds a landing page with a clear structure, honest copy and fast loading, from the offer and audience down to sections, proof, calls to action and the form. Use when creating or rewriting a landing, product, service or campaign page, when a page gets visits but no sign-ups or enquiries, the hero is vague, the page is slow on phones, or someone asks for a high-converting page. Does not invent testimonials, numbers or logos.
license: MIT
---

# UI landing page

Most weak landing pages fail before any design work: the visitor cannot tell within a few seconds what is offered, for whom, and what to do next. Big stock photos and invented praise make it worse. Fix the message first, then the layout, then the speed.

## 1. Collect the facts

Ask the user, and do not fill gaps with guesses:

- **Who** arrives and from where: an ad, search, a social post, an email. The page should continue the promise of that link.
- **The offer** in one sentence, and the price or how pricing works.
- **One goal**: buy, book a call, sign up, send an enquiry, call or message. One primary action, repeated; at most one secondary.
- **Proof that exists**: real reviews with permission, client names that may be shown, real numbers with their source, certifications, guarantees.
- **Objections** customers actually raise: price, trust, delivery time, payment method, what happens after.

If proof does not exist, leave that section out. Never write sample testimonials, star ratings, client logos, "trusted by 10,000 customers" or countdown timers that reset. They mislead visitors and in many countries break consumer protection rules.

## 2. Structure

A sequence that fits most offers:

1. **Hero:** headline saying what it is and for whom in plain words; one supporting line with the main benefit; the primary action; something concrete (product image, real screenshot, short demo). Not a slogan.
2. **Problem and result:** the situation of the visitor and what changes after.
3. **How it works:** three or four steps.
4. **Details:** features stated as what the user gets, pricing or how to get a quote.
5. **Proof:** real reviews, cases, numbers with sources.
6. **Questions:** the real objections, answered briefly. `details` elements work well.
7. **Final call to action** with the same wording as the first.

Keep navigation minimal on campaign pages. Every extra link is a way out, but keep a way to contact and the legal links.

## 3. Copy rules

- Headlines say the thing: "Accounting software for pharmacies in Lahore", not "Elevating your financial journey".
- Use the customer's words from emails, calls and reviews.
- Specific beats big: "Delivery in 2 to 4 working days across Pakistan" rather than "Fast delivery".
- Button text says what happens: "Get a quote", "Start free trial", "Message us on WhatsApp". Not "Submit" or "Learn more" everywhere.
- Short paragraphs, plain words, no filler. Write in the visitor's language; offer Urdu or another language if the audience uses it.

## 4. Layout and visual

- Use the full width with sensible side padding; alternate full-width sections, keep text columns readable around 60 to 75 characters.
- One primary button style used only for the main action.
- Real photos and screenshots, compressed, with dimensions set. Decorative images get empty alt text.
- Contrast and focus states as everywhere: text over hero images needs a solid or darkened backdrop to stay readable.
- Mobile first: the hero and primary action must fit on a 375 px screen above the fold without a giant image pushing them down.

## 5. The form or action

- Ask for the minimum: name and one contact method is often enough for an enquiry. Every extra field loses people.
- Follow html-accessible-forms: labels, autofill, clear errors, keep input after an error.
- Say what happens next and when: "We reply within one working day."
- Thank-you state on the same page or a separate page that can be measured; no fake "only 2 left".
- Protect against spam with a honeypot field and server-side rate limits before reaching for a captcha.

## 6. Speed and measurement

- The hero image is usually the Largest Contentful Paint. Serve it in the right size and format, do not lazy-load it, consider `fetchpriority="high"`; see performance-lcp-fix and performance-image-optimization.
- Keep third-party scripts (chat, heatmaps, multiple pixels) to what is used. Each one costs interaction speed.
- Fonts: one family, two weights; see performance-font-loading.
- Measure the goal: a conversion event on the real success, not on the button click. Respect consent rules for tracking.
- Change one thing at a time when testing variations, and only with enough traffic to tell the difference.

## 7. Check before launch

Read the page on a phone in under ten seconds: can you say what it offers and what to do? Test the form end to end (does the email or lead arrive?), all links, Open Graph preview, page title and description, 320 px and 200% zoom, keyboard use, and a Lighthouse run on mobile.

## Report

Deliver the section outline with the copy, the list of proof used and its source, what was left out for lack of evidence, the measurement set up, and performance numbers. Publishing, ad spend and any claim about results need the user's approval.
