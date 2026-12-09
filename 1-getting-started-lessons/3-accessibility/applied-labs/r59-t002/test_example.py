import json
import os
import unittest
from pathlib import Path

from example import FIXTURES, order_plan

# R59_FIXTURES lets the evidence script prove that a wrong expectation fails.
CASES = json.loads(
    Path(os.environ.get("R59_FIXTURES", FIXTURES)).read_text(encoding="utf-8")
)


class OrderPlanTest(unittest.TestCase):
    def check(self, name):
        case = CASES[name]
        self.assertEqual(order_plan(case["plan"]), case["expected"])

    def test_smallest_valid(self):
        self.check("smallest_valid")

    def test_boundary_empty_plan(self):
        self.check("boundary_empty_plan")

    def test_normal_chain(self):
        self.check("normal_chain")

    def test_smallest_invalid_self_dependency(self):
        self.check("smallest_invalid_self_dependency")

    def test_two_task_cycle(self):
        self.check("invalid_two_task_cycle")

    def test_unknown_dependency(self):
        self.check("invalid_unknown_dependency")

    def test_unknown_dependency_is_reported_before_cycle(self):
        result = order_plan({"A": ["A"], "B": ["X"]})
        self.assertEqual(result["error"], "unknown_dependency")


if __name__ == "__main__":
    unittest.main()
