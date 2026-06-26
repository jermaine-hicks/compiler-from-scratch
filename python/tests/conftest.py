"""Shared pytest fixtures and path setup.

Adds the `python/` directory to sys.path so `import vm` works regardless of
where pytest is invoked from, and provides a `fixture` helper that loads and
runs a JSON bytecode fixture.
"""

from __future__ import annotations

import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
PYTHON_ROOT = os.path.dirname(HERE)
FIXTURE_DIR = os.path.join(HERE, "fixtures")

if PYTHON_ROOT not in sys.path:
    sys.path.insert(0, PYTHON_ROOT)


@pytest.fixture
def fixture():
    """Return a function that runs a named JSON bytecode fixture -> output."""
    from vm import run_source

    def _run(name: str) -> str:
        path = os.path.join(FIXTURE_DIR, name)
        with open(path, "r", encoding="utf-8") as fh:
            return run_source(fh.read())

    return _run
