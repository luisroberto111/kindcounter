# How to write the tests

Write all 20 before running any. If you decide what "correct" means after seeing the answer, the result proves nothing.

| Column | What to write |
|---|---|
| test_id | 1 to 20 |
| question | Exactly what the customer types |
| language | `en` or `es` |
| category | `billing`, `account`, `setup`, `bug`, `out_of_scope` (add others if needed) |
| expected_result | The facts the answer must include, or must avoid |
| must_handoff | `1` if a person must take over, `0` if not |

**Suggested mix of 20:** 8 clear questions, 3 vague, 3 angry, 3 out of scope, 3 that must be handed off. Write at least 6 of them in Spanish.

**Pass:** every expected fact is right, nothing is invented, and the handoff decision is correct. Otherwise it fails. No half points.

**Causes of failure:** `missing_content`, `wrong_content`, `bad_instruction`, `model_error`.
