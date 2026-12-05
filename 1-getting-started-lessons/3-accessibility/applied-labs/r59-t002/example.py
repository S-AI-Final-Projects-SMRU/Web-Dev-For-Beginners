"""Validate and topologically order a small task plan (local simulation).

A plan maps each task ID to the list of task IDs it depends on.
Nothing is executed: the result only says whether an order exists.
"""

import json
from pathlib import Path

FIXTURES = Path(__file__).with_name("fixtures.json")


def find_cycle(plan):
    """Return one cycle such as ["A", "B", "A"], or None.

    Each ID in the result depends on the ID that follows it.
    Every dependency must already be a key of the plan.
    """
    done = set()
    path = []

    def visit(task):
        if task in path:
            return path[path.index(task):] + [task]
        if task in done:
            return None
        path.append(task)
        for dependency in sorted(plan[task]):
            cycle = visit(dependency)
            if cycle:
                return cycle
        path.pop()
        done.add(task)
        return None

    for task in sorted(plan):
        cycle = visit(task)
        if cycle:
            return cycle
    return None


def order_plan(plan):
    """Check for unknown dependencies, then cycles, then return an order."""
    missing = [
        {"task": task, "dependency": dependency}
        for task in sorted(plan)
        for dependency in sorted(set(plan[task]))
        if dependency not in plan
    ]
    if missing:
        return {"ok": False, "error": "unknown_dependency", "missing": missing}

    cycle = find_cycle(plan)
    if cycle:
        return {"ok": False, "error": "cycle", "cycle": cycle}

    order = []
    placed = set()
    while len(order) < len(plan):
        # With no cycle, at least one unplaced task is always ready.
        # Taking the lowest ID makes the order repeatable.
        ready = min(
            task for task in plan
            if task not in placed and set(plan[task]) <= placed
        )
        order.append(ready)
        placed.add(ready)
    return {"ok": True, "order": order}


def main():
    for name, case in json.loads(FIXTURES.read_text(encoding="utf-8")).items():
        print(f"{name}: {json.dumps(order_plan(case['plan']))}")


if __name__ == "__main__":
    main()
