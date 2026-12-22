---
name: pakistan-whatsapp-orders
description: Sets up WhatsApp ordering for Pakistani shops so every order is saved, numbered, confirmed and paid without getting lost in chat. Use when a shop sells through WhatsApp, adds an order on WhatsApp button, forgets orders in long chats, gets payment screenshots, has several staff on one number, or asks whether to use a wa.me link, the Business app or the Cloud API. For API templates and webhooks use whatsapp-cloud-api.
license: MIT
---

# Pakistan WhatsApp orders

The chat is a good shop counter and a bad order book. Orders get lost when the only record is a message, and when the site opens WhatsApp before it has saved anything.

## 1. Pick the smallest thing that works

| Situation | Use |
| --- | --- |
| A few orders a day, one person | Click-to-chat link and the Business app with labels and quick replies |
| Website with a cart | Save the order on the site, then open WhatsApp with the order number |
| Several staff, status messages, many orders | Cloud API, through a shared inbox or your own system |

Do not start with the API. It brings template approval, webhooks and message costs. Since 1 October 2026 Meta charges for service replies above 1,000 a month per business number, and also for utility templates sent inside the 24-hour window. Both were free before, so older cost calculations are wrong. Read Meta's current pricing page and rate card for Pakistan before you give the user a number.

Moving a number from the app to the API can affect how the app works with it. Check Meta's current rules, and tell the user before anything changes on a number customers already know.

## 2. Save first, then open the chat

```js
const ORDER_PHONE = '923001234567'; // country code, no plus, no leading zero

export async function orderOnWhatsApp(cart, customer) {
  const response = await fetch('/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': cart.id },
    body: JSON.stringify({ items: cart.items.map(({ sku, qty }) => ({ sku, qty })), customer }),
  });
  if (!response.ok) throw new Error('The order was not saved. Please try again.');
  const order = await response.json(); // prices and total come from the server
  const text = [
    `Assalam o Alaikum, mera order #${order.number} hai.`,
    ...order.items.map((item) => `${item.qty} x ${item.name}`),
    `Total: Rs ${order.total}`,
    'Order confirm karne ke liye yeh message bhej dein.',
  ].join('\n');
  window.location.href = `https://wa.me/${ORDER_PHONE}?text=${encodeURIComponent(text)}`;
}
```

- `window.open` after an `await` is blocked by many mobile browsers. Change the location, or show a normal link after saving.
- The customer can edit the text before sending. The total in the chat is only a message. The saved order decides the price.
- Some people never press Send. Show orders saved without a chat to staff as `not_confirmed`, and show the customer a page with the order number.
- Keep the text short. Send the order number and items, not the full address.
- The server must honour the idempotency key, with a stable cart ID, or a double tap creates two orders.

## 3. States and one owner

```text
new -> confirmed -> paid or cod -> packed -> shipped -> delivered
  \-> cancelled                              \-> returned
```

Every chat order gets a number, including those typed by hand. Staff create the order in the system **while** chatting, then paste the summary back:

```text
Order #1042 confirm:
2 x Lawn suit (M, blue) = Rs 7,600
Delivery Lahore = Rs 250
Total = Rs 7,850, cash on delivery
Address: House 12, Street 4, Model Town
Sab sahi hai? YES likh dein.
```

The customer's YES to this exact summary settles most "I ordered another size" disputes. Changed after YES? Send a new summary with the same number.

Set one person responsible per chat. Two people answering one customer give two prices.

## 4. Information to collect, in one message

Size or variant, quantity, full name, address with area and landmark, city, second phone, payment method. Ask for everything at once with a form-like message saved as a quick reply. Seven separate questions lose the customer.

Voice notes are common. Write what was agreed in the text summary, because nobody can search a voice note later.

## 5. Payments in chat

- Send account title, IBAN or wallet number from a **saved** message. A wrong digit typed by hand sends money to a stranger.
- A screenshot is a claim, not a payment. Check the bank or wallet account, save the transaction ID on the order, and refuse an ID that was used before.
- Tell customers on the site: "We only take payment to accounts named Example Store". Copies of shop profiles with other account numbers are a known fraud.
- Never ask for a PIN, OTP or card number in chat.

## 6. With the Cloud API

- Check the `X-Hub-Signature-256` header against the raw body before reading it.
- Reply 200 fast and process in a queue. Webhooks repeat, so keep the message ID (`wamid`) unique.
- Free text is allowed for 24 hours after the customer's last message. After that only an approved template goes out.
- Give buttons order-bound IDs such as `confirm:1042:token`. A tap on an old message must not confirm a cancelled order, so check the current state on the server.
- If a bot fails to understand twice, hand over to a person and stop the bot for that chat.
- Ask for permission before marketing messages and keep the time of consent. An order is not permission for offers. Blocks and reports hurt the number's standing.

## 7. Privacy and staff changes

Use a business number, never a staff member's private SIM. If that person leaves, the customers leave too. Turn on two-step verification, and review linked devices each month. Do not add customers to groups without asking, because group members can see each other's numbers.

## 8. Prove it

Every evening, compare three numbers: orders created, orders confirmed in chat, and chats with an address but no order number. The third must be zero. Test the button on Android, iPhone and desktop, inside the Instagram and Facebook browsers, with a slow connection and a double tap.

## Report

State the option chosen and why, where orders are saved, states and responsible people, how payments are checked, message costs with the source and date, and open points. Ask before you send any message to customers, submit templates, or change the business number.
