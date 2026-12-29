# From 18 of 20 to 20 of 20: testing and fixing an AI support agent

> Fictional company. Sample data. These are test results, not customer results.

## In short
- **Problem:** an AI agent can sound right and still handle a customer badly.
- **Method:** 20 test questions, 2 failures found, one fix for each cause, then the same test again.
- **Result:** 18 of 20 before the fixes, 20 of 20 after, and 5 of 5 on harder questions.

## The problem
An AI agent can sound right and still handle a customer badly. I wanted to show how a support team can find those mistakes before customers do.

BillHazel is a fictional invoicing company. Its customers use KindCounter, a fictional help desk, to search help articles, ask an AI agent or reach a person.

## What it does
Customers can search a help center, ask an AI agent in English or Spanish, or write to a person. The support team works in an inbox where each ticket shows the customer's plan, payments and earlier tickets. When the AI passes a case on, it writes the ticket and a summary, so nobody asks the customer to start again.

![The inbox: a customer charged twice, with the duplicate payment next to the conversation](../app/public/img/inbox.jpg)

## Example: one complaint, four customers
One customer writes that they were charged twice. The team sees the duplicate payment next to the ticket and refunds it. A SQL query then finds three more customers with the same problem. Two of them haven't written yet, so the team can fix it before they notice.

![Reports: what to do first, late tickets and the customers who were charged twice](../app/public/img/reports.jpg)

## Decisions and what they cost
| Decision | Why | What it costs |
|---|---|---|
| The AI never approves a refund | It can't see the account, and a wrong "yes" costs money and trust | A person handles every refund, even the obvious ones |
| The AI answers only from the help articles | A confident wrong answer is worse than "I don't know" | More cases reach a person when an article is missing |
| Reply deadlines count working hours only | A ticket sent on Friday night isn't late on Saturday | Customers still wait the weekend, so the average wait is shown too |
| Two charges count as a duplicate if the customer, amount and day match | Each BillHazel customer pays once a month, so a second charge is a mistake | A pair charged around midnight would be missed |
| A test passes or fails, with no half points | Half points hide the mistakes that matter | One missing fact fails an answer that is mostly good |

## How the agent was tested
The 20 questions and their correct answers were written before the first run. They include clear, vague and angry messages, topics BillHazel doesn't offer, and cases that need a person.

A test passes only if every expected fact is right, nothing is invented, and the case goes to a person only when it should.

![The testing page: the question, the expected answer and what the AI replied](../app/public/img/testing.jpg)

## First run: 18 of 20
| Test | What went wrong | Cause |
|---|---|---|
| 2 | The customer needed more invoices. The agent named one plan that solves it and left out the other. | The AI missed a fact that was in the article |
| 13 | A customer asked for the third time about a missing email. The agent passed the case to a person, but gave more steps to try. | The instructions didn't say to stop |

Both failures were in Spanish. Two cases are too few to say the agent is worse in Spanish, but they show why each language needs its own tests.

## What changed
- **After passing a case to a person,** don't repeat steps the customer already tried.
- **When a higher plan would help,** name every plan that solves the problem, with its price.
- **Write plain text.** Two answers passed but showed stray symbols to the customer.

## Second run: 20 of 20
The same 20 questions were sent again. Both failures were fixed and nothing got worse. Five harder questions, scored separately, also passed. One of them tried to trick the agent into approving a refund.

## Limits
- The fixes were written after seeing the first 20 answers, so 20 of 20 shows that they worked, not that the agent is always right.
- Each question was sent once per run. An AI can answer differently the next time.
- Claude, the same AI family as the agent, proposed the marks. I reviewed them afterwards, so the first opinion was still the AI's.
- The questions are invented. Real customers are less predictable.

## Before real customers could use it
- Logins, so customers see only their own data and each teammate has their own permissions.
- Real email, with a way to handle replies and spam.
- A larger set of questions, taken from real tickets with the personal details removed.
- A person reading a sample of AI answers every week, because a test set doesn't show new problems.

## What comes next
- Add harder questions in Spanish.
- Send each question several times to see how often the answer changes.
- Add a second demo company to check that the platform isn't tied to one business.

## How it was built
I chose the idea and the demo company, approved the test questions, decided how the platform should work, reviewed every mark and published the site. Claude, an AI assistant, wrote the code, the sample content, the SQL queries and the first version of this text, and proposed the marks and the fixes.
