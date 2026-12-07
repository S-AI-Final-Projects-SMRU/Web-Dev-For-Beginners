# R59-T006 Verification Report

- **Task**: typed tool dispatch, refactor of the teaching example
- **Lesson**: `1-getting-started-lessons/1-intro-to-programming-languages`
- **Command**: `python3 work/R59-T006/run_checks.py`. It exits non-zero if any check fails.
- **Inputs, expected and actual results (after and before the refactor), tool versions**: [results.json](./results.json)
- **Clean-copy run**: [clean-run.txt](./clean-run.txt)

## Results

| Check | Result |
| --- | --- |
| 10 fixture cases: add(2,3), multiply(2,3), zero and negative, decimal, unknown tool, string `a`, boolean `a`, missing `b`, unknown tool with bad args, text that is not JSON | actual matches expected |
| Before/after equivalence (`dispatch_baseline` vs `dispatch`) | identical on all 10 cases and on 6 extra malformed inputs |
| A failed call runs no tool (counting stub around the real tools) | 0 tool calls on every failing case, for both versions |
| unittest in a fresh process | 8 tests, exit 0 |
| Same tests with `add_2_3` expected 6 instead of 5 | 8 tests, exit 1 |

## Refactor

The baseline checks the request shape, the allowlist and the arguments in one function. The refactor extracts one named responsibility, argument checking, into `validate_arguments`. The contract does not change: the same envelope and error codes, in the same check order.

## Scope and limits

- The lesson introduces programming languages and developer tools, and does not teach tool names, argument schemas, dispatch or error envelopes. The lab is presented as practice for the lesson's variables, statements and control flow.
- It is a local contract fixture. It is not an MCP server: there is no transport, no session and no model, and no network is used.
- It makes no claim about hardware, cloud services or model performance.
- Results use ordinary Python arithmetic.

## Boundary decisions

- `true` is rejected even though Python treats it as 1.
- `NaN` and infinity are rejected.
- An unknown tool is reported before bad arguments.
- `Add` does not match `add`.
