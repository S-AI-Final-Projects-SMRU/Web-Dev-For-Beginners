# R59-T002: Validate a Task Plan

A local simulation for [Creating Accessible Webpages](../../README.md). It validates and orders task IDs and runs no tasks.

## Run

Needs Python 3 (standard library only). From the repository root:

```bash
python3 1-getting-started-lessons/3-accessibility/applied-labs/r59-t002/example.py
python3 -m unittest discover -s 1-getting-started-lessons/3-accessibility/applied-labs/r59-t002 -p "test_*.py"
```

Inputs and expected results are in [fixtures.json](fixtures.json). The [lesson section](../../README.md#applied-lab-validate-a-task-plan-r59-t002) shows the exact output.

## Contract

- A plan maps each task ID to a list of the task IDs it depends on.
- Unknown dependencies are reported by task ID, before cycle detection.
- Cycles, including a task that depends on itself, are rejected.
- `{"A": []}` is the smallest non-empty valid plan. An empty plan is also valid.

## Limits

The lesson does not teach dependency graphs; the link to predictable keyboard focus order is only an analogy. The example does not test accessibility and does not validate the shape of malformed input. Recursive cycle detection is meant for small plans.
