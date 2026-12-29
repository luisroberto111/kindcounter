# SQL practice

> Fictional data, separate from the project.

Open `practice.db` in DB Browser for SQLite and use the **Execute SQL** tab. Try each one yourself first. Save your queries in `my-practice.sql`. If you are stuck for 10 minutes, ask Claude for a hint, not the query.

**Tables**
- `customers`: customer_id, name, country, plan
- `tickets`: ticket_id, customer_id, created_at, category, priority, status, first_response_min

| # | Question | You will need |
|---|---|---|
| 1 | Show every customer in Bolivia. | `SELECT`, `WHERE` |
| 2 | How many tickets are there in total? | `COUNT(*)` |
| 3 | How many tickets are open? | `COUNT` with `WHERE` |
| 4 | Show the five slowest first responses, slowest first. | `ORDER BY`, `DESC`, `LIMIT` |
| 5 | How many tickets does each category have? Largest first. | `GROUP BY` |
| 6 | What is the average first response time for each priority? Round to one decimal. | `AVG`, `ROUND`, `GROUP BY` |
| 7 | Which tickets never got a first response? How many are there? | `IS NULL` |
| 8 | How many tickets does each country have? | `JOIN`, `GROUP BY` |
| 9 | Which customers wrote more than 6 times? | `JOIN`, `GROUP BY`, `HAVING` |
| 10 | Which customers have no tickets? | `LEFT JOIN`, `IS NULL` |
| 11 | What percentage of tickets is solved in each category? Round to one decimal. | `SUM` with `CASE`, or `AVG` of a condition |

Then explain exercises 8 and 10 out loud in English, in under a minute each. The difference between `JOIN` and `LEFT JOIN` is a common interview question.
