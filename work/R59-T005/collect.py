"""Collect the R59-T005 evidence. Run from the repository root:
    python3 work/R59-T005/collect.py
Each run below is a fresh Python process. Writes work/R59-T005/results.json and exits
non-zero if any recorded expectation does not hold."""
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LAB = ROOT / "2-js-basics/2-functions-methods/applied-labs/r59-t005"
DISCOVER = ["python3", "-m", "unittest", "discover", "-s", str(LAB), "-p", "test_*.py"]
ENV = {**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
ENV.pop("R59_T005_FORCE_FAIL", None)


def run(command, cwd=ROOT, **extra_env):
    done = subprocess.run(command, cwd=cwd, env={**ENV, **extra_env}, capture_output=True, text=True)
    tests = re.search(r"Ran (\d+) tests?", done.stderr)
    return {"exit": done.returncode, "tests": int(tests.group(1)) if tests else None,
            "stdout": done.stdout, "stderr_tail": done.stderr.strip().splitlines()[-3:]}


def mutated_run(old, new):
    """Run the tests against a copy of the lab whose example.py has one deliberate bug."""
    with tempfile.TemporaryDirectory() as tmp:
        copy = Path(tmp) / "lab"
        shutil.copytree(LAB, copy, ignore=shutil.ignore_patterns("__pycache__"))
        source = (copy / "example.py").read_text()
        assert old in source, old
        (copy / "example.py").write_text(source.replace(old, new, 1))
        return run(["python3", "-m", "unittest", "discover", "-s", str(copy), "-p", "test_*.py"])


normal = run(DISCOVER)
forced = run(DISCOVER, R59_T005_FORCE_FAIL="1")
example = run(["python3", str(LAB / "example.py")])

import importlib.util
spec = importlib.util.spec_from_file_location("example", LAB / "example.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
relevance = module.make_local_relevance()
expected = {"complete-timer-reference": "pass", "missing-asset": "fail", "unrelated-control": "review"}
scenarios = [{"name": name, "input": module.SCENARIOS[name], "expected_status": want,
              "actual": module.check_scenario(module.SCENARIOS[name], relevance)}
             for name, want in expected.items()]

mutations = {
    "asset is no longer required": mutated_run('FIELDS = ("asset", ', 'FIELDS = ('),
    "every control counts as related": mutated_run("if not relevance(scenario[\"control\"], scenario[\"threat\"]):", "if False:"),
}

checks = {
    "unit tests pass, nonzero count, exit 0": normal["exit"] == 0 and (normal["tests"] or 0) > 0,
    "forced wrong result fails, exit nonzero": forced["exit"] != 0 and (forced["tests"] or 0) > 0,
    "scenario statuses match expectation": all(s["actual"]["status"] == s["expected_status"] for s in scenarios),
    "example output ends with exit 0": example["exit"] == 0,
    "tests fail against every deliberate bug": all(m["exit"] != 0 for m in mutations.values()),
}
summary = {
    "status": "PASS" if all(checks.values()) else "FAIL",
    "toolVersions": {"python": platform.python_version(), "unittest": "standard library",
                     "os": f"{platform.system()} {platform.machine()}"},
    "commands": {"example": "python3 2-js-basics/2-functions-methods/applied-labs/r59-t005/example.py",
                 "tests": 'python3 -m unittest discover -s 2-js-basics/2-functions-methods/applied-labs/r59-t005 -p "test_*.py"',
                 "forcedFailure": "R59_T005_FORCE_FAIL=1 <tests command>"},
    "checks": checks,
    "runs": {"normal": normal, "forcedFailure": forced, "example": example,
             "deliberateBugs": mutations},
    "scenarios": scenarios,
}
(Path(__file__).with_name("results.json")).write_text(json.dumps(summary, indent=2) + "\n")
print(summary["status"], json.dumps(checks, indent=1))
sys.exit(0 if summary["status"] == "PASS" else 1)
