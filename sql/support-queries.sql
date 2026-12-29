-- Fictional company. Sample data.
-- These queries feed the "Reports" page. They read the invented customers, payments, tickets and ratings.

-- 1. Which problems bring the most tickets, and how do customers rate the help?
-- LEFT JOIN keeps the tickets without a rating. A normal JOIN would drop them and the count would be too low.
SELECT ticket_tags.tag, COUNT(*) AS tickets, ROUND(AVG(ratings.score), 1) AS average_rating
FROM ticket_tags
LEFT JOIN ratings ON ratings.ticket_id = ticket_tags.ticket_id
GROUP BY ticket_tags.tag
ORDER BY tickets DESC, ticket_tags.tag;

-- 2. Which team has the most open work?
-- Open tickets need the team. Waiting tickets need the customer.
SELECT team, SUM(status = 'open') AS open, SUM(status = 'waiting') AS waiting
FROM tickets
GROUP BY team
ORDER BY open DESC, waiting DESC, team;

-- 3. Which tickets are late?
-- Late means past the deadline without a first reply.
SELECT ticket_id, subject, team, priority, reply_due
FROM tickets
WHERE first_reply_at IS NULL AND status <> 'solved'
  AND reply_due < strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
ORDER BY reply_due;

-- 4. Do we reply on time at each priority?
-- Only tickets that already have a first reply can be measured.
SELECT priority, COUNT(*) AS replied, SUM(first_reply_at <= reply_due) AS on_time,
  ROUND(AVG((julianday(first_reply_at) - julianday(created_at)) * 24 * 60)) AS average_minutes
FROM tickets
WHERE first_reply_at IS NOT NULL
GROUP BY priority
ORDER BY CASE priority WHEN 'urgent' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END;

-- 5. Are first replies getting faster?
-- Groups the last 12 weeks by the Monday they start. Hours include nights and weekends.
SELECT date(created_at, 'weekday 0', '-6 days') AS week_starting, COUNT(*) AS tickets,
  ROUND(AVG((julianday(first_reply_at) - julianday(created_at)) * 24), 1) AS average_hours,
  ROUND(100.0 * AVG(first_reply_at <= reply_due)) AS percent_on_time
FROM tickets
WHERE first_reply_at IS NOT NULL AND created_at >= date('now', 'weekday 0', '-83 days')
GROUP BY week_starting
ORDER BY week_starting;

-- 6. Which customers were charged twice and not refunded?
-- Finds two paid charges for the same amount on the same day, and any open billing ticket about it.
-- Limit: it misses a pair charged just before and just after midnight.
SELECT customers.customer_id, customers.name, date(payments.paid_on) AS charged_on, payments.amount, COUNT(*) AS charges,
  (SELECT MAX(ticket_id) FROM tickets
   WHERE tickets.customer_id = customers.customer_id AND topic = 'billing' AND tickets.status <> 'solved') AS open_ticket
FROM payments
JOIN customers ON customers.customer_id = payments.customer_id
WHERE payments.status = 'paid'
GROUP BY customers.customer_id, charged_on, payments.amount
HAVING COUNT(*) > 1
ORDER BY charged_on DESC;

-- 7. Which customers keep writing about the same problem?
-- Three or more tickets with the same tag.
SELECT customers.customer_id, customers.name, ticket_tags.tag, COUNT(*) AS tickets
FROM tickets
JOIN ticket_tags ON ticket_tags.ticket_id = tickets.ticket_id
JOIN customers ON customers.customer_id = tickets.customer_id
GROUP BY customers.customer_id, ticket_tags.tag
HAVING COUNT(*) >= 3
ORDER BY COUNT(*) DESC, customers.name
LIMIT 8;

-- 8. Which paying customers are unhappy and might leave?
-- Paying customers whose average rating is 2.5 or lower.
SELECT customers.customer_id, customers.name, customers.plan, COUNT(*) AS ratings, ROUND(AVG(ratings.score), 1) AS average_rating
FROM ratings
JOIN tickets ON tickets.ticket_id = ratings.ticket_id
JOIN customers ON customers.customer_id = tickets.customer_id
WHERE customers.plan <> 'Free'
GROUP BY customers.customer_id
HAVING AVG(ratings.score) <= 2.5
ORDER BY average_rating, ratings DESC
LIMIT 8;
