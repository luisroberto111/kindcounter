# KindCounter

> Fictional company. Sample data.

## 1. What it does
KindCounter is simple help desk software for small SaaS companies with 2 to 15 support agents.

**Main features**
1. **Shared inbox:** email and website chat in one place.
2. **Ticket ownership:** who is responsible, the status and the priority.
3. **Help center:** articles that customers can read on their own.
4. **Saved replies:** common answers the team can reuse.
5. **Basic reports:** ticket volume, response time and satisfaction.

**What it does NOT do**
- Phone support
- Mobile app
- Built-in AI agent

## 2. Typical customer
A small company that sells invoicing software. Its four support agents share one email account, so some customers get two replies and others get none. They sign up to see who owns each conversation.

## 3. Plans and prices

| Plan | Price per agent, per month | Includes | Limits |
|---|---|---|---|
| **Free** | $0 | Shared inbox, ticket ownership | 2 agents, 1 email address |
| **Team** | $12 | Everything in Free + help center, saved replies | 10 agents, 3 email addresses |
| **Pro** | $24 | Everything in Team + basic reports | 15 agents, 10 email addresses |

**Billing rules**
- **Trial:** 14 days of Pro, no card needed. Afterwards the account moves to Free.
- **Payment:** monthly, charged in advance, in US dollars.
- **Adding an agent mid-month:** charged right away, only for the days left. Formula: plan price x days left / days in the billing month, counting the day the agent is added. Example: Team, 15 of 30 days left = $6.00.
- **Removing an agent mid-month:** the agent keeps access until the billing month ends. No partial refund. The next bill is lower.

## 4. Ten common support problems
Invented messages, written the way a customer might type them.

| # | Problem | Example message |
|---|---|---|
| 1 | Login | "hi, i asked for a password reset 3 times and no email. checked spam too. i have customers waiting" |
| 2 | Billing | "Why was I charged again today? I only added one person to the team, my bill was already paid on the 1st" |
| 3 | Setup | "Trying to connect our support email but it just says connection failed. What am I doing wrong?" |
| 4 | Bug | "Reports say 0 tickets today. We answered at least 30 this morning, so something is broken" |
| 5 | Refund, angry | "I CANCELLED last month and you charged me AGAIN. I want my money back today or I'm calling my bank" |
| 6 | Trial ended (Spanish) | "Hola, ayer teníamos respuestas guardadas y hoy ya no aparecen. ¿Las perdimos?" |
| 7 | Plan limits | "We're on Team and I can't find the reports page. Where is it?" |
| 8 | Not offered | "whats the name of your app? cant find it on my phone" |
| 9 | Account security | "The account owner left the company and nobody has the password. Can you change the owner to me?" |
| 10 | Vague | "its not working again" |

## 5. Support rules
- **Channels:** email and website chat
- **Hours:** Monday to Friday, 9:00 to 18:00 (UTC-4). The AI agent answers at any time.

| Priority | Example | First response target |
|---|---|---|
| Urgent | Nobody on the team can log in, or data from another company is visible | 1 hour |
| Normal | Email connection fails, wrong charge | 4 working hours |
| Low | How-to question, feature request | 1 working day |

**A person must take over when:**
- Money may need to be returned
- Account ownership, security or private data is involved
- The customer asks for data to be deleted
- The customer already followed the article and it didn't work
- The customer asks for a person

## 6. Refunds and cancellation
| Situation | Rule |
|---|---|
| Charged by mistake, such as twice or after cancelling | Full refund, always |
| First paid month, asked within 7 days of the payment | Full refund, once per account |
| Any other case | No refund. Access continues until the billing month ends |

- The AI agent explains the rule. A person checks the account and approves every refund.
- Cancelling stops the next payment. The account then moves to Free.
