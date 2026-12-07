# R59-T006: Typed Tool Dispatch

A **local simulation** for [Introduction to Programming Languages and Modern Developer Tools](../../README.md). It reads a JSON request, checks it, and runs one of two allowed tools. It is not an MCP server: there is no transport, no session and no AI model, and nothing leaves your computer.

## Run

Needs Python 3 (standard library only). From the repository root:

```bash
python3 1-getting-started-lessons/1-intro-to-programming-languages/applied-labs/r59-t006/example.py
python3 -m unittest discover -s 1-getting-started-lessons/1-intro-to-programming-languages/applied-labs/r59-t006 -p "test_*.py"
```

Inputs and expected replies are in [fixtures.json](fixtures.json). The [lesson section](../../README.md#applied-lab-typed-tool-dispatch-r59-t006) shows the exact output. The tests report 8 tests and `OK`.

## Contract

- A request is JSON text with exactly `"tool"` and `"args"`, for example `{"tool": "add", "args": {"a": 2, "b": 3}}`.
- Only `add` and `multiply` are allowed. `args` must have exactly `a` and `b`, and both must be finite numbers (`true`, `"2"` and `NaN` are rejected).
- Checks run in order: request shape (`invalid_request`), allowlist (`unknown_tool`), arguments (`invalid_arguments`). The first failure is returned.
- Success: `{"ok": true, "tool": ..., "result": ...}`. Failure: `{"ok": false, "error": {"code": ..., "message": ...}}`.
- A failed call runs no tool at all, and there is no fallback to a similar name: `Add` is not `add`.

## Refactor

`dispatch_baseline` does everything in one function. `dispatch` is the same contract with one responsibility extracted: argument checking moved into `validate_arguments`. The tests prove that both give identical replies on every fixture case and on extra malformed inputs.

## Limits

The lesson introduces programming languages and does not teach JSON tool calls. The lab only uses its ideas of statements, variables and control flow in a small, concrete program. Results are ordinary Python arithmetic, so very large numbers and float rounding behave as Python does.
