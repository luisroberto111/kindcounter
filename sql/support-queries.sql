-- Fictional company. Sample data.
-- These queries feed the "Reports" page. They read the tickets in the inbox.

-- 1. Which topics bring the most tickets?
SELECT topic, COUNT(*) AS tickets
FROM tickets
GROUP BY topic
ORDER BY tickets DESC, topic;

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
