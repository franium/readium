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


def screens(node):
    if isinstance(node, dict):
        for key, value in node.items():
            if key == "hierarchyRoot":
                yield value
            else:
                yield from screens(value)
    elif isinstance(node, list):
        for value in node:
            yield from screens(value)


for path in sorted(pathlib.Path(sys.argv[1]).rglob("commands-*.json")):
    for screen in screens(json.loads(path.read_text())):
        found = []
        texts(screen, found)
        print(f"{path.stem}: {' | '.join(found)}")
