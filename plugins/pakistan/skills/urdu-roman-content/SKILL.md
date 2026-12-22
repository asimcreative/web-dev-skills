---
name: urdu-roman-content
description: Writes and edits natural Roman Urdu for apps, shops, SMS, WhatsApp and support, with one spelling list and a polite tone. Use when text sounds translated or like Hindi, when hai, hy and he are mixed, when product pages, checkout messages or notifications need Roman Urdu, when customers write Roman Urdu and search or replies must handle it, or when choosing between Urdu script, Roman Urdu and English.
license: MIT
---

# Roman Urdu content

Roman Urdu has no official spelling, so ten writers produce ten versions. Bad text usually has one of three faults: it is English translated word by word, it uses Hindi words, or it is written like a teenager's chat.

## 1. Is it the right choice?

| Situation | Best choice |
| --- | --- |
| Chat, SMS, WhatsApp, social posts, order updates | Roman Urdu |
| Buttons and menus | English words people know, or Urdu script. Roman Urdu buttons often look odd |
| News, religion, education, government, older readers | Urdu script |
| Terms, privacy, medical and legal text | Approved Urdu script or English. Roman spelling is too unclear |
| Overseas families, second generation | Roman Urdu, simple words |

Ask who reads it, on which channel, and get three real messages from customers. Copy **their** level, not the brand manager's.

## 2. Rules of tone

- Always `aap`, with plural polite verbs: `aap order kar sakte hain`. Never `tum` or `tu` in business text.
- Polite command with `-ein`: `karein`, `likhein`, `bhejein`, `intezar karein`. Not `karo`, and not the stiff `kijiye` everywhere.
- The shop says `hum`: `hum aap ko call karenge`. One staff member in a chat may say `main`. Then `kar raha hoon` or `kar rahi hoon` depends on the person, so automatic messages use `hum`.
- Avoid guessing the customer's gender. `Aap ka order mil gaya` works for everybody. `Aap aaye hain` does not always.
- `Assalam o Alaikum` once at the start of a chat is normal. `Shukriya` at the end. Skip both in a one-line OTP or status SMS.

## 3. Urdu words, not Hindi

| Avoid | Use |
| --- | --- |
| dhanyavaad | shukriya |
| kripya | barah-e-karam, or simply `karein` |
| namaste | Assalam o Alaikum |
| samay | waqt, time |
| sahayata | madad |
| prayog, upyog | istemal |
| suvidha | sahulat |
| uttar, prashn | jawab, sawal |
| pratiksha | intezar |
| dhyan dein | khayal rakhein, tawajjo dein |

Keep English for things people name in English: order, delivery, size, account, password, payment, refund, size chart, discount. `Aadaigi` is fine on a poster, but in a checkout `payment` is clearer.

## 4. One spelling list

Agree a list like this and store it beside the translation files. Any list works if everyone follows it.

| Word | Use | Not |
| --- | --- | --- |
| is, are | hai, hain | hy, he, h, hen |
| in | mein | main, me, mn |
| I | main | mein, mai |
| no, not | nahi | nhi, nai, nahin |
| and | aur | or, aor |
| from | se | sy, say |
| of | ka, ke, ki | k, ky |
| what, did | kya | kia |
| did (verb) | kiya | kia, kya |
| yes | ji haan | g, han |
| please do | karein | karen, kren |
| very | bohat | bht, bahut |
| this | yeh | ye, yh |
| he, that | woh | wo, vo |

`main` (I) and `mein` (in), `kya` (what) and `kiya` (did), `aur` (and) and English `or` change the meaning. These are errors, not style.

No chat abbreviations: `plz`, `ap`, `kr`, `rha`. Capital letter at the start of a sentence, and a full stop at the end.

## 5. Write the thought, not the translation

| English | Word by word | Natural |
| --- | --- | --- |
| Your order has been placed successfully. | Aap ka order kamyabi se rakh diya gaya hai. | Aap ka order mil gaya hai. Shukriya! |
| Something went wrong. Please try again. | Kuch ghalat ho gaya. | Order save nahi hua. Dobara koshish karein. |
| Are you sure you want to delete? | Kya aap ko yaqeen hai ke aap mitana chahte hain? | Yeh address delete kar dein? |
| Out for delivery | Delivery ke liye bahar | Aap ka parcel aaj deliver hoga. |
| No results found | Koi natija nahi mila | "Lawn suit" nahi mila. Doosra naam likh kar dekhein. |
| We respect your privacy | Hum aap ki raazdari ki izzat karte hain | Aap ka number sirf delivery ke liye istemal hoga. |

Method: say it aloud to an imaginary customer at the counter, write that down, then fix the spelling with the list. Short sentences. The verb closes the sentence.

Facts first in messages:

```text
Example Store: Aap ka parcel aaj 2 se 6 baje ke darmiyan aayega.
Order #1042, Rs 4,350 cash. Rider: 0300 1234567
```

Do not promise what the shop cannot check. "Kal pakka mil jayega" comes back as a complaint. Never invent urgency such as "Sirf aaj!" when the offer runs all week.

## 6. In the product

- Language tag: `lang="ur-Latn"`, direction left to right. With `lang="ur"` screen readers and font rules expect Urdu script.
- Keep Roman Urdu as its own locale (`ur_Latn`), not as a mix inside the English file.
- `one` and `other` forms: `1 item`, `3 items`. Do not put Urdu plural endings on English words by code.
- SMS: plain Latin letters keep 160 characters per part. Watch out for curly quotes and the long dash, which switch the whole SMS to 70.
- Search and support: customers write `qameez`, `kameez`, `kamiz`. Add synonyms from your own search log, and do not "correct" the customer.
- SEO: people do search in Roman Urdu, but do not copy every page three times. Make a Roman Urdu page when it answers a real question from the search report, and write it fresh.

## 7. Review

1. Search for the wrong forms in the list:

```bash
grep -rnwiE "hy|nhi|kia|plz|bht|ap|rha|krna|dhanyavaad|kripya|samay" resources/lang src/locales
```

2. Two readers, one from Karachi or Lahore and one who does not know the product, read it aloud. Where they stop, rewrite.
3. Check names, prices, dates and phone numbers against the source.
4. Check `aap` and `tum` in the whole set. One slip in a payment reminder sounds rude.

## Report

Give the finished text with the English meaning beside each line, the spelling list used, words left in English and why, sentences that need a native reader, and lengths for SMS. Ask for approval before a text goes to customers. Never say that a native speaker checked it unless one did.
