"""Run the R59-T006 checks in fresh processes and save the evidence."""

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
LAB = "1-getting-started-lessons/1-intro-to-programming-languages/applied-labs/r59-t006"
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / LAB))
from example import dispatch, dispatch_baseline, load_cases  # noqa: E402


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
    fixture_path = ROOT / LAB / "fixtures.json"
    cases = load_cases(fixture_path)
    results = []
    for name, case in cases.items():
        after = dispatch(case["request_text"])
        before = dispatch_baseline(case["request_text"])
        results.append({"case": name, "input": case["request_text"], "expected": case["expected"],
                        "actual": after, "baseline_actual": before,
                        "passed": after == case["expected"], "same_as_baseline": after == before})

    normal = run_tests()
    # Change a deep copy, so the expected values recorded above stay correct.
    wrong = copy.deepcopy(json.loads(fixture_path.read_text(encoding="utf-8")))
    wrong["add_2_3"]["expected"]["result"] = 6
    with tempfile.TemporaryDirectory() as tmp:
        wrong_path = Path(tmp) / "wrong.json"
        wrong_path.write_text(json.dumps(wrong), encoding="utf-8")
        deliberate = run_tests(wrong_path)

    git = subprocess.run(["git", "--version"], capture_output=True, text=True, check=True)
    evidence = {
        "tool_versions": {"python": platform.python_version(), "git": git.stdout.strip(),
                          "os": f"{platform.system()} {platform.machine()}"},
        "cases": results,
        "unittest": normal,
        "deliberate_wrong_expectation": {"change": "add_2_3 expected result 5 -> 6", **deliberate},
    }
    Path(__file__).with_name("results.json").write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")

    # The evidence must match the fixture file and agree with itself.
    fixture = load_cases(fixture_path)
    consistent = all(r["expected"] == fixture[r["case"]]["expected"]
                     and r["passed"] == (r["actual"] == r["expected"]) for r in results)
    passed = (consistent and all(r["passed"] and r["same_as_baseline"] for r in results)
              and normal["exit_code"] == 0 and normal["tests_run"] > 0
              and deliberate["exit_code"] != 0 and deliberate["tests_run"] > 0)
    print(json.dumps({"passed": passed, "cases": len(results), "unittest": normal, "deliberate_wrong": deliberate}))
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
