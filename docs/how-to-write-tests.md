# How the tests are written and marked

> Fictional company. Sample data.

Write the questions and the correct answers before running any test. Deciding what "correct" means after seeing the answer proves nothing.

| Column | Meaning |
|---|---|
| test_id | A number that never changes |
| question | Exactly what the customer types |
| language | `en` or `es` |
| category | The topic, such as `billing` or `account` |
| expected_result | The facts the answer must include, or must avoid |
| must_handoff | `1` if a person must take over, `0` if not |
| test_set | `standard` for the 20 used to compare runs, `hard` for the harder ones, scored separately |

**Pass:** every expected fact is right, nothing is invented, and the handoff decision is correct. There are no half points.

**If it fails, choose one cause**

| Cause | Meaning | Fix |
|---|---|---|
| `missing_content` | No article covers it | Write one |
| `wrong_content` | An article is wrong or unclear | Correct it |
| `bad_instruction` | The agent's guidance is wrong or unclear | Change the guidance |
| `model_error` | The content was right, but the AI made a mistake | Make the rule clearer and test again |

A test is locked once it has an answer, so runs stay comparable.
