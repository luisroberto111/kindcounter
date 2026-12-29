# KindCounter: a support desk with a tested AI agent

> Fictional company. Sample data.

KindCounter is a fictional help desk platform, like Zendesk or Intercom. BillHazel, a fictional invoicing company, uses it to support its customers.

- **Customer side:** help center, AI agent, requests to a person
- **Support team side:** inbox, private notes, saved replies, deadlines, escalations, article editor, reports
- **Proof:** the AI agent is tested with 20 questions, fixed and tested again, with the results in SQL

It is a demo: it sends no emails and has no logins. An online school will be the second demo company.

## Open it
Double-click `start.cmd`, or run `npm start` in this folder. Then go to http://localhost:4173. It needs Node 24 or newer. On a new computer, run `npm install` once first.

The help center, tests and data pages work without an account. The AI agent needs a Claude API account: run `ant auth login` (ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart), or copy `.env.example` to `.env` and add a key.

| Folder | What it holds |
|---|---|
| `companies/billhazel` | Company rules, help articles, agent guidance and test questions |
| `4-tests` | How to write and mark tests |
| `archive` | The first version, when KindCounter was the company being supported |
| `5-api` | API notes |
| `6-sql` | `project.db` (test results), `support.db` (tickets), practice and the final queries |
| `7-case-study` | The write-up |
| `app` | The website, the server and the agent connection. `npm test` checks it |

**Visitor version:** close the app, then run `npm run visitor` to see what the public will see: live chat with limits, a private copy of the tickets and articles for each visitor, and no way to run or mark tests. Limits: $1 of AI use per day (change it with `KC_DAILY_USD` in `.env`), 15 messages per visitor per day, 10 per conversation, 500 characters each. When the site is online, `KC_PUBLIC_HOST` must hold its address. A restart resets these counts, so before publishing also set a monthly spend limit in the Claude Console (https://platform.claude.com/spending/spend-limits).

To use another Claude model, add a line such as `KC_MODEL=claude-haiku-5-5` to `.env`.

## Rules
1. Only invented data. Nothing from a real company: no customers, conversations, numbers, processes, screenshots or documents.
2. Every deliverable says "Fictional company. Sample data."
3. Test results are never presented as real customer results.
4. Claude built the app and drafted the fictional content, such as articles and sample messages. I review it, make the decisions, run the tests and write the final queries. In runs 1 and 2, Claude proposed the marks, and the test lab says so. I must review them before publishing. I must be able to explain everything without notes.
5. API keys never go in these files, in screenshots or in a chat.

## Progress
- [ ] 1. Company: `companies/billhazel/company.md`
- [ ] 2. Eight help articles: `companies/billhazel/articles/`
- [ ] 3. Agent guidance and handoff rules: `companies/billhazel/guidance.md`
- [x] 4. Twenty test questions, with expected results written BEFORE testing: `companies/billhazel/test-questions.csv`
- [ ] 5. SQL practice: `6-sql/practice-exercises.md`
- [ ] 6. API practice: `5-api/api-notes.md`
- [x] 7. First run: 20 tests sent, results saved in `6-sql/project.db`
- [x] 8. Causes found and fixed
- [ ] 9. Second run: the same 20 tests, plus 5 new ones reported separately
- [ ] 10. Final queries: `6-sql/project-queries.sql`
- [ ] 11. Case study: `7-case-study/case-study.md`
- [ ] 12. 60-90 second video of one real failure and its fix

## Before publishing
- [ ] Checked my employment contract for side project and intellectual property rules (do this first)
- [ ] Nothing comes from my employer
- [ ] I reviewed the marks of every run, and updated the note in the test lab
- [ ] Monthly spend limit set in the Claude Console
- [ ] No API key in any file, screenshot or video
- [ ] I can explain every decision and every query
- [ ] Someone else understood it in five minutes
