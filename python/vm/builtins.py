"""Native builtin functions callable from MiniC bytecode via CALL_BUILTIN.

Each entry maps a name to (arity, implementation). Signatures must match
ts/src/builtins.ts. The typechecker guarantees argument types, so these are
written assuming well-typed inputs but still guard arity.
"""

from __future__ import annotations

from typing import Any, Callable


def _str(n: Any) -> str:
    # MiniC `str(int)` -> decimal string.
    return str(int(n))


def _str_bool(b: Any) -> str:
    return "true" if b else "false"


def _len(s: Any) -> int:
    return len(s)


def _concat(a: Any, b: Any) -> str:
    return a + b


def _abs(n: Any) -> int:
    return abs(int(n))


def _min(a: Any, b: Any) -> int:
    return a if a < b else b


def _max(a: Any, b: Any) -> int:
    return a if a > b else b


# name -> (arity, fn)
BUILTINS: dict[str, tuple[int, Callable[..., Any]]] = {
    "str": (1, _str),
    "str_bool": (1, _str_bool),
    "len": (1, _len),
    "concat": (2, _concat),
    "abs": (1, _abs),
    "min": (2, _min),
    "max": (2, _max),
}
