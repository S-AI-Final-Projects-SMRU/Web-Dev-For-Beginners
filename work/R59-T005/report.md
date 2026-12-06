# R59-T005 Verification Report

- **Lesson**: `2-js-basics/2-functions-methods/README.md`, section "Functions as parameters for functions"
- **Added**: `applied-labs/r59-t005/example.py`, `applied-labs/r59-t005/test_example.py`, a linked "Applied lab" section in the lesson
- **Command**: `python3 -m unittest discover -s 2-js-basics/2-functions-methods/applied-labs/r59-t005 -p "test_*.py"`
- **Evidence**: [results.json](./results.json), written by `python3 work/R59-T005/collect.py` (inputs, expected versus actual, exit codes, tool versions)

## How the example illustrates the lesson, and where it stops

`setTimeout` receives a function and decides when to call it. The checker receives a `relevance(control, threat)` function and decides when to ask it. A deterministic keyword table supplies that function locally, so the lab runs offline with the same result every time.

It stops short in three ways: JavaScript runs a timer callback later on the event loop while the Python example calls the function at once; the table matches keywords, not meaning; and nothing here reaches a real service.

## Baseline

Before this task the lesson had no applied lab and there was no `applied-labs/` folder.

## Scenarios (three fictional, all tied to the named section)

| Scenario | Expected | Actual |
| --- | --- | --- |
| `complete-timer-reference` | pass | pass |
| `missing-asset` (empty asset) | fail, "missing field: asset" | fail, "missing field: asset" |
| `unrelated-control` (a font choice for a timer bug) | review, "control does not address the named threat" | review, same reason |

## Results

| Run (fresh process each) | Result |
| --- | --- |
| Tests | 23 run, all pass, exit 0 |
| `R59_T005_FORCE_FAIL=1` (first test expects "fail") | 23 run, 1 fails, exit 1 |
| Tests against a copy where `asset` is no longer required | fails, exit 1 |
| Tests against a copy where every control counts as related | fails, exit 1 |

The tests cover normal, boundary (field length of 9 versus 10 characters, whitespace-only and padded values, "none" residual risk) and failure cases (missing fields, wrong types, unknown lesson section, simulated service outage). They also check that an incomplete scenario never reaches the service, that the outcome follows whatever callable is passed in, and that the lesson's invocation and expected output match the real output.

## What this mock does not establish about a real service

- Network delay, timeouts, rate limits and sign-in. Only a simulated `ServiceUnavailable`, `TimeoutError` and `ConnectionError` are tested.
- Understanding of reworded text. A test records that the table rejects a paraphrase a real service might accept.
- Answers that change between service versions, cost, or privacy of the text sent.
- Whether a human would agree that a control addresses a threat. The checker verifies structure only; explanations are not graded.

No claim is made about real hardware, cloud service behavior or trained-model performance. Python 3.15.2 was used; the lab asks for 3.9 or newer but was not run on 3.9.
