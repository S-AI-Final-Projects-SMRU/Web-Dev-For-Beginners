"""Run the R59-T002 checks in fresh processes and save the evidence."""

import copy
import json
import os
import platform
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LAB = "1-getting-started-lessons/3-accessibility/applied-labs/r59-t002"
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / LAB))
from example import order_plan  # noqa: E402


def run_tests(fixtures=None):
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1")
    env.pop("R59_FIXTURES", None)
    if fixtures:
        env["R59_FIXTURES"] = str(fixtures)
    done = subprocess.run(
        [sys.executable, "-m", "unittest", "discover", "-s", LAB, "-p", "test_*.py"],
        cwd=ROOT, env=env, capture_output=True, text=True,
    )
    count = re.search(r"Ran (\d+) test", done.stderr)
    return {"exit_code": done.returncode, "tests_run": int(count.group(1)) if count else 0}


def main():
    cases = json.loads((ROOT / LAB / "fixtures.json").read_text(encoding="utf-8"))
    results = []
    for name, case in cases.items():
        actual = order_plan(case["plan"])
        results.append({"case": name, "input": case["plan"], "expected": case["expected"],
                        "actual": actual, "passed": actual == case["expected"]})

    normal = run_tests()
    # Change a deep copy, so the expected values already recorded above stay correct.
    wrong_cases = copy.deepcopy(cases)
    wrong_cases["normal_chain"]["expected"]["order"] = ["C", "B", "A"]
    with tempfile.TemporaryDirectory() as tmp:
        wrong = Path(tmp) / "wrong.json"
        wrong.write_text(json.dumps(wrong_cases), encoding="utf-8")
        deliberate = run_tests(wrong)

    git = subprocess.run(["git", "--version"], capture_output=True, text=True, check=True)
    evidence = {
        "tool_versions": {"python": platform.python_version(), "git": git.stdout.strip(),
                          "os": f"{platform.system()} {platform.machine()}"},
        "cases": results,
        "unittest": normal,
        "deliberate_wrong_expectation": deliberate,
    }
    (Path(__file__).with_name("results.json")).write_text(
        json.dumps(evidence, indent=2) + "\n", encoding="utf-8")

    # The evidence must match the fixture file and agree with itself.
    fixture = json.loads((ROOT / LAB / "fixtures.json").read_text(encoding="utf-8"))
    consistent = all(r["expected"] == fixture[r["case"]]["expected"]
                     and r["passed"] == (r["actual"] == r["expected"]) for r in results)

    passed = (consistent and all(r["passed"] for r in results)
              and normal["exit_code"] == 0 and normal["tests_run"] > 0
              and deliberate["exit_code"] != 0 and deliberate["tests_run"] > 0)
    print(json.dumps({"passed": passed, "unittest": normal, "deliberate_wrong": deliberate}))
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
