---
name: freelance-portfolio-review
description: Reviews a web developer's portfolio site, GitHub profile or platform portfolio from a client's point of view and returns a ranked list of fixes. Use when a portfolio gets visits but no messages, when it lists 20 technologies and no niche, when demo links are dead, when unsure which projects to show, or before applying for freelance or agency work. For writing one project up use freelance-case-study.
license: MIT
---

# Freelance portfolio review

A client spends seconds on a portfolio before deciding to read further. They look for three things: does this person do what I need, is there proof, and how do I contact them. Review in that order, not by design taste.

## 1. Learn the target first

Ask the user:

- Who should hire them? One or two kinds of client: "small shops that need WooCommerce fixes", "agencies that need Laravel help".
- What kind of work do they want more of, and less of?
- Where does traffic come from: a platform, LinkedIn, search, links in proposals?
- What happened so far: visits, messages, replies?

Without a target, every review becomes "make it nicer". Write the target in one sentence and judge everything against it.

## 2. The first screen

Open the site on a phone, in a private window, with a slow connection. Within the first screen:

| Check | Good example |
| --- | --- |
| Who it is for and what problem | "I fix and extend WooCommerce shops for small brands" |
| Proof near the top | One project with a result, or a real client name with permission |
| One clear action | "Tell me about your shop" with email or form |
| Real person | Name, photo, location, time zone |

Fails often seen: "Hi, I'm a passionate full stack developer", a skills bar chart with percentages, a slider, an animation that delays the text.

## 3. The projects

For each project, check:

- Does it match the target client? Three matching projects beat twelve mixed ones. Remove tutorials and clones unless they are labelled and show something specific.
- Is it clear what the user did, alone or in a team?
- Is there a problem and a result, not just a screenshot? See freelance-case-study.
- Does every link work? Dead demos and private repositories hurt more than no link.
- Is it labelled honestly: client work, personal project or demo? Presenting a demo as client work, or another person's design as your own, is a reason to stop reading. Flag every case.
- Is private client data visible in screenshots?

Check links with a script, not by hand:

```bash
grep -oE 'href="https?://[^"]+"' index.html | cut -d'"' -f2 | sort -u | while read -r url; do
  printf '%s %s\n' "$(curl -s -o /dev/null -m 15 -L -w '%{http_code}' "$url")" "$url"
done | sort
```

## 4. The technical quality of the portfolio itself

A developer's portfolio is a work sample. Clients and agencies check it.

- Loads fast on a phone. Measure with the browser's tools or Lighthouse, and report the numbers, not a feeling.
- No console errors, no broken images, no mixed content.
- Title and description per page, readable link previews when shared on WhatsApp or LinkedIn.
- Contact form actually delivers. Send one test message and see where it arrives.
- Basic accessibility: text contrast, alt text, keyboard focus.
- No keys or `.env` files in public repositories.

## 5. GitHub, if clients will look

- Pinned repositories match the target. Each has a README with what it does, a screenshot, how to run it.
- Profile README: one line of niche, link to the portfolio, contact.
- Old forks and empty repositories hidden from pins, not necessarily deleted.
- Commit history looks real. Do not suggest faking activity or contributions.

## 6. Platform portfolios

Items on a marketplace profile are what clients see next to the proposal. Same rules: matching projects first, result in the first line, clear role. Follow the platform's current fields and rules. Copying other freelancers' work or text breaks the rules and the user's reputation.

## 7. Write the review

Rank by effect on the target client, not by effort.

```text
Target: small UK and Gulf shops that need WooCommerce fixes.

Must fix
1. Headline says "Full stack developer". Change to the target sentence.
2. 3 of 8 demo links return 404 (list attached). Fix or remove.
3. The "Fashion store" screenshots show real customer names. Replace with sample data.

Should fix
4. Lead with the checkout repair project. It matches the target best.
5. Contact is only a form, and the test message did not arrive. Add email.

Could fix
6. Home page 4.1 s to show text on a mid phone. Images are not compressed.

Remove
7. Calculator and to-do app. They do not show what the target client buys.
```

Give each item a reason in one line and, where useful, a draft text. Keep the user's own voice. Do not invent achievements, titles, client names or numbers to make the text stronger. Where proof is missing, say "add proof here" and suggest how to get real proof.

## 8. Re-check

After changes, run the link check again, test the form, and look at the first screen on a phone. Suggest a simple measure for the next months: messages per month and their quality, not visits.

## Report

Return the target sentence, the ranked list with reasons, the link check output, honesty and privacy flags, and draft texts. Do not publish changes, delete repositories, or contact anyone. The user decides what to change.
