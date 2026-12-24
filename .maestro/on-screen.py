"""Prints the texts that were on screen when each flow failed, from Maestro's debug output."""
import json
import pathlib
import sys


def texts(node, found):
    if isinstance(node, dict):
        for key in ("text", "accessibilityText", "resource-id"):
            value = node.get(key)
            if isinstance(value, str) and value.strip() and value not in found:
                found.append(value)
        for value in node.values():
            texts(value, found)
    elif isinstance(node, list):
        for value in node:
            texts(value, found)


for path in sorted(pathlib.Path(sys.argv[1]).rglob("screen-hierarchy/*.json")):
    found = []
    texts(json.loads(path.read_text()), found)
    print(f"ON SCREEN {path.parent.parent.name}, {path.stem}: {' | '.join(found)}")
