#!/usr/bin/env python3
"""Command-line runner for the MiniC VM.

Usage:
    python run_vm.py <bytecode.json>

Reads a JSON bytecode file and executes it, printing program output to stdout.
"""

from __future__ import annotations

import sys

from vm import VMError, run_source
from vm.loader import BytecodeError


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        sys.stderr.write("usage: run_vm.py <bytecode.json>\n")
        return 1
    try:
        with open(argv[1], "r", encoding="utf-8") as fh:
            text = fh.read()
    except OSError as exc:
        sys.stderr.write(f"error: {exc}\n")
        return 1

    try:
        output = run_source(text)
    except BytecodeError as exc:
        sys.stderr.write(f"bytecode error: {exc}\n")
        return 2
    except VMError as exc:
        sys.stderr.write(f"runtime error: {exc}\n")
        return 3

    sys.stdout.write(output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
