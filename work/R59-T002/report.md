# R59-T002 Verification Report

- **Task**: dependency-plan validation, boundary-case lesson extension
- **Lesson**: `1-getting-started-lessons/3-accessibility`
- **Command**: `python3 work/R59-T002/run_checks.py` (exits non-zero if any check fails)
- **Inputs, expected and actual results, tool versions**: [results.json](./results.json)

## Results

| Check | Result |
| --- | --- |
| 6 fixture cases (smallest valid, empty, chain, self-dependency, two-task cycle, unknown dependency) | actual matches expected |
| unittest in a fresh process | 7 tests, exit 0 |
| Same tests with a deliberately wrong expected order | 7 tests, exit 1 |

## Scope and limits

The lesson covers web accessibility and does not teach dependency graphs, execution order or cycle handling. The example relates to it only by analogy with predictable keyboard focus order. It is a local simulation that executes no tasks and does not test accessibility. It makes no claim about hardware, cloud services or models.

## Boundary decision

`{"A": []}` is the smallest non-empty valid plan; `{"A": ["A"]}` is rejected as a cycle of length one. An empty plan is valid with an empty order. Unknown dependencies are reported before cycles.
