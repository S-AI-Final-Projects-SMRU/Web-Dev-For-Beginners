"""Tests for example.py.

Run from the repository root:
    python3 -m unittest discover -s 2-js-basics/2-functions-methods/applied-labs/r59-t005 -p "test_*.py"

R59_T005_FORCE_FAIL=1 makes the first test expect the wrong result, to show that a wrong
result fails the run with a non-zero exit code.
"""
import contextlib
import copy
import io
import os
import re
import unittest
from pathlib import Path

import example
from example import (MIN_FIELD_LENGTH, SCENARIOS, ServiceUnavailable, check_scenario,
                     make_local_relevance)

README = Path(__file__).resolve().parents[2] / "README.md"
FORCE_FAIL = os.environ.get("R59_T005_FORCE_FAIL") == "1"


def scenario(**changes):
    data = copy.deepcopy(SCENARIOS["complete-timer-reference"])
    data.update(changes)
    return data


def spy(answer=True):
    """A relevance service that records its calls; stands in for a real one."""
    def relevance(control, threat):
        relevance.calls.append((control, threat))
        return answer
    relevance.calls = []
    return relevance


class NormalScenarios(unittest.TestCase):
    def test_complete_scenario_passes(self):
        expected = "fail" if FORCE_FAIL else "pass"  # deliberate wrong result when forced
        result = check_scenario(SCENARIOS["complete-timer-reference"], make_local_relevance())
        self.assertEqual(result["status"], expected)
        if not FORCE_FAIL:
            self.assertEqual((result["problems"], result["reviews"]), ([], []))

    def test_result_is_deterministic(self):
        runs = [check_scenario(SCENARIOS["complete-timer-reference"], make_local_relevance()) for _ in range(3)]
        self.assertEqual(runs[0], runs[1])
        self.assertEqual(runs[1], runs[2])

    def test_explanation_is_never_graded(self):
        result = check_scenario(SCENARIOS["complete-timer-reference"], make_local_relevance())
        self.assertIs(result["explanation_graded"], False)

    def test_scenario_without_asset_fails(self):
        result = check_scenario(SCENARIOS["missing-asset"], make_local_relevance())
        self.assertEqual((result["status"], result["problems"]), ("fail", ["missing field: asset"]))

    def test_unrelated_control_is_flagged_for_review(self):
        result = check_scenario(SCENARIOS["unrelated-control"], make_local_relevance())
        self.assertEqual(result["status"], "review")
        self.assertEqual(result["reviews"], ["control does not address the named threat"])


class BoundaryScenarios(unittest.TestCase):
    def test_field_length_boundary(self):
        short = "x" * (MIN_FIELD_LENGTH - 1)
        just_enough = "x" * MIN_FIELD_LENGTH
        self.assertEqual(check_scenario(scenario(asset=short), spy())["problems"], ["field too short: asset"])
        self.assertEqual(check_scenario(scenario(asset=just_enough), spy())["status"], "pass")

    def test_whitespace_only_field_counts_as_missing(self):
        self.assertEqual(check_scenario(scenario(asset="   \n\t "), spy())["problems"], ["missing field: asset"])

    def test_surrounding_whitespace_does_not_count_toward_length(self):
        padded = " " * 20 + "x" * (MIN_FIELD_LENGTH - 1) + " " * 20
        self.assertEqual(check_scenario(scenario(asset=padded), spy())["problems"], ["field too short: asset"])

    def test_residual_risk_claiming_none_is_flagged(self):
        result = check_scenario(scenario(residual_risk="None, the risk is fully removed"), spy())
        self.assertEqual((result["status"], result["reviews"]), ("review", ["residual risk claims none"]))


class FailureScenarios(unittest.TestCase):
    def test_every_missing_field_is_reported(self):
        for field in example.FIELDS:
            broken = scenario()
            del broken[field]
            with self.subTest(field=field):
                self.assertEqual(check_scenario(broken, spy())["problems"], [f"missing field: {field}"])

    def test_wrong_types_fail_instead_of_crashing(self):
        for value in (None, 7, ["asset"], {}):
            with self.subTest(value=value):
                self.assertEqual(check_scenario(scenario(asset=value), spy())["status"], "fail")
        self.assertEqual(check_scenario("not a mapping", spy())["problems"], ["scenario must be a mapping"])

    def test_unknown_lesson_section_fails(self):
        result = check_scenario(scenario(lesson_section="Return values"), spy())
        self.assertEqual(result["problems"], ["unknown lesson section"])

    def test_all_problems_are_listed_together(self):
        result = check_scenario(scenario(asset="", control="short", lesson_section="x"), spy())
        self.assertEqual(result["problems"], ["missing field: asset", "field too short: control", "unknown lesson section"])


class InjectedService(unittest.TestCase):
    """The contribution focus: the checker depends on a callable, not on a service."""

    def test_the_outcome_follows_whatever_callable_is_passed_in(self):
        data = scenario()
        self.assertEqual(check_scenario(data, spy(True))["status"], "pass")
        self.assertEqual(check_scenario(data, spy(False))["status"], "review")

    def test_the_service_receives_the_control_then_the_threat(self):
        service = spy()
        data = scenario()
        check_scenario(data, service)
        self.assertEqual(service.calls, [(data["control"], data["threat"])])

    def test_an_incomplete_scenario_never_reaches_the_service(self):
        service = spy()
        check_scenario(scenario(asset=""), service)
        self.assertEqual(service.calls, [])

    def test_an_unavailable_service_is_a_review_not_a_crash(self):  # simulated outage
        for error in (ServiceUnavailable("offline"), TimeoutError("slow"), ConnectionError("reset")):
            def broken(control, threat, error=error):
                raise error
            with self.subTest(error=type(error).__name__):
                result = check_scenario(scenario(), broken)
                self.assertEqual(result["status"], "review")
                self.assertEqual(result["reviews"], [f"relevance service unavailable: {error}"])

    def test_a_programming_error_in_the_adapter_is_not_hidden(self):
        def buggy(control, threat):
            raise KeyError("bug")
        with self.assertRaises(KeyError):
            check_scenario(scenario(), buggy)

    def test_the_local_adapter_is_only_a_keyword_table(self):
        relevance = make_local_relevance()
        threat = SCENARIOS["complete-timer-reference"]["threat"]
        self.assertTrue(relevance("Pass the reference without brackets", threat))
        # A real service might accept this paraphrase; the table does not. That gap is the simulation's limit.
        self.assertFalse(relevance("Hand over the function itself, never its result", threat))


class LessonAgreesWithExample(unittest.TestCase):
    def setUp(self):
        self.readme = README.read_text(encoding="utf-8")
        self.section = self.readme.split("<!-- r59-t005:start -->")[1].split("<!-- r59-t005:end -->")[0]

    def test_the_named_lesson_section_exists(self):
        for name in example.LESSON_SECTIONS:
            self.assertIn(f"\n## {name}\n", self.readme)

    def test_the_documented_invocation_runs_this_example(self):
        commands = re.findall(r"```bash\n(.+?)\n```", self.section)
        self.assertEqual(commands[0], "python3 2-js-basics/2-functions-methods/applied-labs/r59-t005/example.py")
        self.assertTrue(Path(__file__).with_name("example.py").exists())

    def test_the_documented_output_matches_the_real_output(self):
        documented = re.search(r"\*\*Expected output:\*\*\n\n```text\n(.+?)\n```", self.section, re.S).group(1)
        captured = io.StringIO()
        with contextlib.redirect_stdout(captured):
            self.assertEqual(example.main(), 0)
        self.assertEqual(captured.getvalue().rstrip("\n"), documented)

    def test_the_lesson_labels_the_simulation_and_names_the_prerequisite(self):
        self.assertIn("This is a simulation.", self.section)
        self.assertIn("Python 3.9 or newer, standard library only", self.section)
        self.assertIn("not a real service", self.section)


if __name__ == "__main__":
    unittest.main()
