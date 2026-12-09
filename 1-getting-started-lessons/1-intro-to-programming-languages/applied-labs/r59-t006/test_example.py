import json
import os
import unittest

import example
from example import FIXTURES, dispatch, dispatch_baseline, load_cases, validate_arguments

# R59_FIXTURES lets the evidence script prove that a wrong expectation fails.
CASES = load_cases(os.environ.get("R59_FIXTURES", FIXTURES))


def counting_tools():
    """The real tools, wrapped so a test can see which ones ran."""
    calls = []

    def wrap(name):
        def tool(a, b):
            calls.append(name)
            return example.TOOLS[name](a, b)
        return tool

    return {name: wrap(name) for name in example.TOOLS}, calls


class FixtureTest(unittest.TestCase):
    def test_every_fixture_case(self):
        for name, case in CASES.items():
            with self.subTest(case=name):
                self.assertEqual(dispatch(case["request_text"]), case["expected"])

    def test_required_contract(self):
        self.assertEqual(CASES["add_2_3"]["expected"]["result"], 5)
        self.assertEqual(CASES["multiply_2_3"]["expected"]["result"], 6)
        self.assertEqual(CASES["unknown_tool"]["expected"]["error"]["code"], "unknown_tool")
        self.assertEqual(CASES["string_a"]["expected"]["error"]["code"], "invalid_arguments")


class EquivalenceTest(unittest.TestCase):
    """The refactor must give exactly the same reply as the baseline."""

    def test_same_reply_on_every_fixture_case(self):
        for name, case in CASES.items():
            with self.subTest(case=name):
                self.assertEqual(dispatch(case["request_text"]), dispatch_baseline(case["request_text"]))

    def test_same_reply_on_extra_inputs(self):
        extra = ['{"tool": "add", "args": {"a": NaN, "b": 1}}', '{"tool": 7, "args": {}}',
                 '[]', '{"tool": "add"}', '{"tool": "add", "args": {"a": 1, "b": 2, "c": 3}}', '']
        for text in extra:
            with self.subTest(text=text):
                self.assertEqual(dispatch(text), dispatch_baseline(text))
                self.assertFalse(dispatch(text)["ok"])


class NoOtherToolRunsTest(unittest.TestCase):
    def test_failed_call_runs_no_tool(self):
        for name, case in CASES.items():
            if case["expected"]["ok"]:
                continue
            for run in (dispatch, dispatch_baseline):
                with self.subTest(case=name, version=run.__name__):
                    tools, calls = counting_tools()
                    run(case["request_text"], tools)
                    self.assertEqual(calls, [])

    def test_successful_call_runs_only_the_named_tool(self):
        tools, calls = counting_tools()
        dispatch(CASES["add_2_3"]["request_text"], tools)
        self.assertEqual(calls, ["add"])


class ValidateArgumentsTest(unittest.TestCase):
    """The extracted responsibility, tested on its own."""

    def test_accepts_two_numbers(self):
        self.assertEqual(validate_arguments({"a": 2, "b": 3.5}), ((2, 3.5), None))

    def test_rejects_text_bool_infinity_and_wrong_keys(self):
        for args in ({"a": "2", "b": 3}, {"a": True, "b": 3}, {"a": float("inf"), "b": 1},
                     {"a": 1}, {"a": 1, "b": 2, "c": 3}, [1, 2]):
            with self.subTest(args=json.dumps(args, default=str)):
                values, problem = validate_arguments(args)
                self.assertIsNone(values)
                self.assertEqual(problem["error"]["code"], "invalid_arguments")


if __name__ == "__main__":
    unittest.main()
