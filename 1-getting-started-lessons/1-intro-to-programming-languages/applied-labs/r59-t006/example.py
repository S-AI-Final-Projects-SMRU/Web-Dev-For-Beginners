"""Dispatch local JSON tool calls through an allowlist (local simulation).

A request is JSON text such as {"tool": "add", "args": {"a": 2, "b": 3}}.
Every reply is a dictionary in one of two shapes, called the envelope:
  success: {"ok": True, "tool": "add", "result": 5}
  error:   {"ok": False, "error": {"code": "...", "message": "..."}}

This is a local contract fixture. It is not an MCP server: there is no
transport, no session and no model. Nothing leaves this process.
"""

import json
import math
import sys
from pathlib import Path

FIXTURES = Path(__file__).with_name("fixtures.json")


def add(a, b):
    return a + b


def multiply(a, b):
    return a * b


# The allowlist: only these names can ever be run.
TOOLS = {"add": add, "multiply": multiply}
ARGUMENT_NAMES = ("a", "b")


def error(code, message):
    return {"ok": False, "error": {"code": code, "message": message}}


def is_number(value):
    # bool is a subclass of int in Python, so True would otherwise count as 1.
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    return math.isfinite(value)


def read_request(text):
    """Parse the JSON text and check its outer shape. Returns (request, error)."""
    try:
        request = json.loads(text)
    except (TypeError, ValueError):
        return None, error("invalid_request", "request is not valid JSON text")
    if not isinstance(request, dict) or set(request) != {"tool", "args"}:
        return None, error("invalid_request", 'request must have exactly "tool" and "args"')
    if not isinstance(request["tool"], str):
        return None, error("invalid_request", '"tool" must be a string')
    return request, None


# --- Baseline: one function does everything -------------------------------

def dispatch_baseline(text, tools=TOOLS):
    request, problem = read_request(text)
    if problem:
        return problem
    name = request["tool"]
    if name not in tools:
        return error("unknown_tool", f"tool {name!r} is not allowed")
    args = request["args"]
    if not isinstance(args, dict) or set(args) != set(ARGUMENT_NAMES):
        return error("invalid_arguments", 'args must have exactly "a" and "b"')
    for key in ARGUMENT_NAMES:
        if not is_number(args[key]):
            return error("invalid_arguments", f"{key!r} must be a finite number")
    return {"ok": True, "tool": name, "result": tools[name](args["a"], args["b"])}


# --- Refactor: argument validation extracted into one named function --------

def validate_arguments(args):
    """The extracted responsibility. Returns ((a, b), None) or (None, error)."""
    if not isinstance(args, dict) or set(args) != set(ARGUMENT_NAMES):
        return None, error("invalid_arguments", 'args must have exactly "a" and "b"')
    for key in ARGUMENT_NAMES:
        if not is_number(args[key]):
            return None, error("invalid_arguments", f"{key!r} must be a finite number")
    return (args["a"], args["b"]), None


def dispatch(text, tools=TOOLS):
    """Same contract as dispatch_baseline: request shape, then allowlist, then arguments."""
    request, problem = read_request(text)
    if problem:
        return problem
    name = request["tool"]
    if name not in tools:
        return error("unknown_tool", f"tool {name!r} is not allowed")
    values, problem = validate_arguments(request["args"])
    if problem:
        return problem
    return {"ok": True, "tool": name, "result": tools[name](*values)}


def load_cases(path=FIXTURES):
    cases = json.loads(Path(path).read_text(encoding="utf-8"))
    for case in cases.values():
        # Most cases store the request as JSON; "request_text" is for malformed text.
        case.setdefault("request_text", json.dumps(case.get("request")))
    return cases


def main():
    for name, case in load_cases().items():
        print(f"{name}: {json.dumps(dispatch(case['request_text']))}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
