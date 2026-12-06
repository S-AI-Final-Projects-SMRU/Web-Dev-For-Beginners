"""R59-T005: a security-scenario rubric checker for the lesson section
"Functions as parameters for functions" (../../README.md).

The lesson passes a function to setTimeout so that setTimeout decides when to call it.
This lab does the same with an external dependency: the checker never talks to a service
itself. It receives a callable, `relevance(control, threat) -> bool`, and a deterministic
local adapter stands in for the real service.

SIMULATION / MOCK: the local adapter is a keyword lookup table. It establishes none of the
behavior a real relevance service would have: network latency, timeouts, rate limits,
authentication, changing answers between versions, or judging paraphrased text by meaning.
It is only a way to run the rubric offline and get the same answer every time.

The checker verifies a structural rubric only. A human reviewer judges the explanations.
Standard library only; Python 3.9 or newer.
"""
from __future__ import annotations

from typing import Callable, Dict, List, Tuple

LESSON_SECTIONS = ("Functions as parameters for functions",)
FIELDS = ("asset", "threat", "control", "residual_risk")
MIN_FIELD_LENGTH = 10  # characters left after stripping whitespace

# The injected dependency: does this control address this threat?
RelevanceService = Callable[[str, str], bool]


class ServiceUnavailable(Exception):
    """What a real adapter would raise when its service cannot be reached."""


# --- local fixtures -------------------------------------------------------------------

# threat keyword -> control keywords that count as addressing it (lower case, substring match)
RELEVANCE_TABLE: Dict[str, Tuple[str, ...]] = {
    "parentheses": ("without parentheses", "reference"),
    "undefined": ("without parentheses", "reference", "fakes the timer"),
}

SCENARIOS: Dict[str, dict] = {
    "complete-timer-reference": {
        "lesson_section": "Functions as parameters for functions",
        "asset": "The displayDone function reference handed to setTimeout",
        "threat": "Writing displayDone() with parentheses runs it at once and gives setTimeout "
                  "undefined, so the timer message never appears",
        "control": "Pass displayDone without parentheses and cover it with a test that fakes the timer",
        "residual_risk": "The reference could still be reassigned before the timer fires; "
                         "unlikely in a one-page lesson",
    },
    "missing-asset": {
        "lesson_section": "Functions as parameters for functions",
        "asset": "",
        "threat": "Writing displayDone() with parentheses runs it at once and gives setTimeout "
                  "undefined, so the timer message never appears",
        "control": "Pass displayDone without parentheses and cover it with a test that fakes the timer",
        "residual_risk": "The reference could still be reassigned before the timer fires; "
                         "unlikely in a one-page lesson",
    },
    "unrelated-control": {
        "lesson_section": "Functions as parameters for functions",
        "asset": "The displayDone function reference handed to setTimeout",
        "threat": "Writing displayDone() with parentheses runs it at once and gives setTimeout "
                  "undefined, so the timer message never appears",
        "control": "Choose a friendlier font for the lesson page",
        "residual_risk": "The timer bug can still happen; the font does not change that",
    },
}


# --- the deterministic local adapter --------------------------------------------------

def make_local_relevance(table: Dict[str, Tuple[str, ...]] = RELEVANCE_TABLE) -> RelevanceService:
    """Build the offline stand-in for the relevance service."""
    def relevance(control: str, threat: str) -> bool:
        control, threat = control.lower(), threat.lower()
        return any(key in threat and any(word in control for word in words)
                   for key, words in table.items())
    return relevance


# --- the rubric checker ---------------------------------------------------------------

def _result(status: str, problems: List[str], reviews: List[str]) -> dict:
    return {"status": status, "problems": problems, "reviews": reviews, "explanation_graded": False}


def check_scenario(scenario: object, relevance: RelevanceService) -> dict:
    """Return {'status': 'pass' | 'fail' | 'review', ...} for one scenario.

    fail   - the structure is incomplete (a missing or too-short field, unknown lesson section)
    review - structurally complete, but a person must look: the control may not address the
             threat, the residual risk claims none, or the relevance service was unavailable
    pass   - structurally complete and consistent; the explanation still needs a human
    """
    if not isinstance(scenario, dict):
        return _result("fail", ["scenario must be a mapping"], [])

    problems: List[str] = []
    for field in FIELDS:
        value = scenario.get(field)
        if not isinstance(value, str) or not value.strip():
            problems.append(f"missing field: {field}")
        elif len(value.strip()) < MIN_FIELD_LENGTH:
            problems.append(f"field too short: {field}")
    if scenario.get("lesson_section") not in LESSON_SECTIONS:
        problems.append("unknown lesson section")
    if problems:  # fail fast: an incomplete scenario never reaches the service
        return _result("fail", problems, [])

    reviews: List[str] = []
    try:
        if not relevance(scenario["control"], scenario["threat"]):
            reviews.append("control does not address the named threat")
    except (ServiceUnavailable, TimeoutError, ConnectionError) as error:
        reviews.append(f"relevance service unavailable: {error}")
    if scenario["residual_risk"].strip().lower().startswith(("none", "no residual", "no risk")):
        reviews.append("residual risk claims none")
    return _result("review" if reviews else "pass", [], reviews)


def describe(name: str, result: dict) -> str:
    reasons = result["problems"] + result["reviews"]
    suffix = f" ({'; '.join(reasons)})" if reasons else ""
    return f"{name}: {result['status'].upper()}{suffix}"


def main() -> int:
    relevance = make_local_relevance()
    for name, scenario in SCENARIOS.items():
        print(describe(name, check_scenario(scenario, relevance)))
    print("Simulation: relevance comes from a local lookup table, not a real service.")
    print("Explanations are not graded; a human reviews them.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
