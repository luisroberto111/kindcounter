# KindCounter: a help desk with a tested AI agent

> Fictional company. Sample data. Test results are not customer results.

Portfolio project by **Roberto Collao**.

KindCounter is a fictional help desk platform, similar in idea to Zendesk or Intercom. BillHazel, a fictional invoicing company, uses it to support its customers.

**[Try it live](https://kindcounter.onrender.com)**. The free server sleeps when nobody is using it, so the first visit can take about a minute.

![KindCounter home page with the guided tour and the team inbox](docs/home.jpg)

## Results
| Test run | Passed |
|---|---|
| Before fixes | 18 of 20 |
| After fixes, same questions | 20 of 20 |
| Harder questions | 5 of 5 |

The [case study](docs/case-study.md) explains the two failures, the fixes and the limits of these tests.

## What you can try
- **Start here:** the [two-minute tour](https://kindcounter.onrender.com/#/tour) follows one double charge from the customer's question to the refund and the SQL report.
- **As a customer:** search the help center, ask the AI agent in English or Spanish, or send a request to a person.
- **As the support team:** search 400 tickets, see each customer's plan and payments, refund a double charge, write private notes, escalate to another team, edit articles and see reports built with SQL. All customers, payments and tickets are invented.
- **AI testing:** read every question, the expected answer, what the AI said and how it was marked.
- **AI performance:** pass rates, causes of failure and handoffs. Every chart has a **View SQL** link.

It is a demo: it sends no emails and has no logins. Online, each visitor gets a private copy of the tickets and articles.

## How it works
| Part | Where |
|---|---|
| Website and server (Node.js, no framework) | `app` |
| Company rules, help articles, agent guidance and tests | `companies/billhazel` |
| Test results and the SQL queries behind the reports (SQLite) | `sql` |
| Case study, test method and API notes | `docs` |

The AI agent uses the Claude API. It returns the reply together with the topic, a ticket title and a summary, so the ticket goes to the right team.

**Limits in the public version:** a daily AI budget, 15 messages per visitor per day, 10 per conversation and 500 characters per message. Visitors can't run or mark tests.

The [case study](docs/case-study.md) lists the main decisions, what each one costs and what is missing before real customers could use it.

## Run it on your computer
You need Node.js 24.

1. Run `npm ci`.
2. Copy `.env.example`, name the copy `.env` and add a Claude API key. Without a key, everything works except the AI agent.
3. Run `npm start` and open http://localhost:4173.

`npm test` checks the code. `npm run visitor` shows the version visitors see.

## Who did what
I chose the idea and the demo company, approved the test questions, decided how the platform should work, reviewed every mark and published the site. Claude, an AI assistant, wrote the code, sample content and SQL queries, and proposed the marks and the fixes.
