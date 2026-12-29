# How KindCounter uses the Claude API

> Fictional company. Sample data.

An API lets two programs talk to each other. Here, the KindCounter server sends the customer's question to Claude and gets an answer back.

1. The customer writes a message in the chat.
2. The server sends it to Claude with the agent's guidance and the help articles.
3. Claude returns JSON, which is text organized into named fields: the reply, whether a person is needed, the topic, a ticket title and a summary.
4. The server shows the reply. If a person is needed, it creates the ticket and sends it to the right team.

The API key stays on the server. The browser never receives it.

## Errors caused on purpose
These are real responses from the API, received on 2026-12-29.

| What was wrong | Code | Message | In plain words |
|---|---|---|---|
| A wrong key | 401 | `invalid x-api-key` | "Your key wasn't accepted. Copy it again or create a new one." |
| A required field was missing | 400 | `max_tokens: Field required` | "The request is incomplete. Add the field named in the message." |
| A model that doesn't exist | 404 | `model: claude-does-not-exist` | "That model name isn't right. Check the spelling." |

**A quick rule for support:** codes that start with 4 usually mean the request needs a change. Codes that start with 5 mean the service had a problem, so try again later.

The code is in `app/agent.js`. The limits that protect the budget are in `app/limits.js`.
