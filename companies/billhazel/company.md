# BillHazel

> Fictional company. Sample data.

## 1. What it is
BillHazel is online invoicing software for freelancers and small businesses. They use it to create invoices, send them to clients and see which ones are unpaid.

**It does not** process payments, give tax advice, or offer a mobile app or phone support.

## 2. A typical customer
Ana Rojas, a freelance designer who sends about eight invoices a month and works alone.

## 3. Plans

| Plan | Price per month | Includes | Limits |
|---|---|---|---|
| Free | $0 | Create and send invoices | 3 new invoices a month, 1 user |
| Solo | $9 | Everything in Free + payment reminders | Unlimited invoices, 1 user |
| Studio | $19 | Everything in Solo + repeating invoices | Unlimited invoices, 5 users |

- The free trial gives Studio for 14 days, with no card. Then the account moves to Free.
- Plans are paid monthly, in advance, in US dollars.
- **Moving to a higher plan** is charged right away: price difference x days left / days in the billing month. Solo to Studio with 15 of 30 days left is $5.00.
- **Moving to a lower plan** starts when the billing month ends.

## 4. Support rules
- **Channels:** help center, AI agent and support requests
- **Hours:** Monday to Friday, 9:00 to 18:00 (UTC-4). The AI agent answers at any time.

| Topic | Priority | Team | First reply, in working hours |
|---|---|---|---|
| Security: account access, changed bank details, someone else's data | Urgent | Security | 1 hour |
| Charges and refunds | Normal | Billing | 4 hours |
| Something doesn't work after the usual steps | Normal | Technical | 4 hours |
| Account owner or data deletion | Normal | Security | 4 hours |
| Any other question | Low | General | 9 hours (one working day) |

These rules are applied by the app in `app/tickets.js`.

**Escalate a ticket when** another team must act, the first team can't solve it, or the risk is higher than it first looked. Always write why.

## 5. Refunds and cancellation

| Situation | Rule |
|---|---|
| Charged by mistake, such as twice or after cancelling | Full refund, always |
| First paid month, asked within 7 days of the payment | Full refund, once per account |
| Any other case | No refund. Access continues until the billing month ends |

The AI agent explains the rule. A person checks the account and approves every refund.
