"""Load and validate JSON bytecode modules.

Turns the raw JSON (a dict) emitted by the TypeScript compiler into typed
dataclasses the VM can execute, validating structure along the way.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any

from .opcodes import BYTECODE_VERSION, OPS_WITH_OPERAND, Op


class BytecodeError(Exception):
    """Raised when bytecode is malformed or uses an unknown opcode."""


@dataclass(frozen=True)
class Instr:
    op: Op
    operand: Any = None
    line: int | None = None


@dataclass
class BytecodeFunction:
    name: str
    arity: int
    num_locals: int
    local_names: list[str]
    instrs: list[Instr]


@dataclass
class BytecodeModule:
    version: int
    entry: str
    functions: list[BytecodeFunction] = field(default_factory=list)

    def function(self, name: str) -> BytecodeFunction:
        for f in self.functions:
            if f.name == name:
                return f
        raise BytecodeError(f"no such function: {name!r}")


def _parse_instr(raw: dict[str, Any], fn_name: str, idx: int) -> Instr:
    if "op" not in raw:
        raise BytecodeError(f"{fn_name}[{idx}]: instruction missing 'op'")
    try:
        op = Op(raw["op"])
    except ValueError as exc:
        raise BytecodeError(
            f"{fn_name}[{idx}]: unknown opcode {raw['op']!r}"
        ) from exc

    operand = raw.get("operand")
    # Distinguish an explicit JSON null operand (valid for PUSH_CONST, which
    # encodes a `void` value) from a missing operand key.
    if op in OPS_WITH_OPERAND and "operand" not in raw:
        raise BytecodeError(
            f"{fn_name}[{idx}]: opcode {op.value} requires an operand"
        )
    line = raw.get("line")
    return Instr(op=op, operand=operand, line=line)


def _parse_function(raw: dict[str, Any]) -> BytecodeFunction:
    name = raw.get("name")
    if not isinstance(name, str):
        raise BytecodeError("function missing string 'name'")

    arity = raw.get("arity", 0)
    num_locals = raw.get("numLocals", raw.get("num_locals", 0))
    local_names = raw.get("localNames", raw.get("local_names", []))
    raw_instrs = raw.get("instrs")
    if not isinstance(raw_instrs, list):
        raise BytecodeError(f"function {name!r}: 'instrs' must be a list")

    instrs = [_parse_instr(r, name, i) for i, r in enumerate(raw_instrs)]
    return BytecodeFunction(
        name=name,
        arity=int(arity),
        num_locals=int(num_locals),
        local_names=list(local_names),
        instrs=instrs,
    )


def parse_module(data: dict[str, Any]) -> BytecodeModule:
    """Build a validated :class:`BytecodeModule` from a parsed JSON dict."""
    version = data.get("version")
    if version != BYTECODE_VERSION:
        raise BytecodeError(
            f"unsupported bytecode version {version!r}; expected {BYTECODE_VERSION}"
        )
    entry = data.get("entry", "main")
    raw_fns = data.get("functions")
    if not isinstance(raw_fns, list) or not raw_fns:
        raise BytecodeError("module has no functions")

    functions = [_parse_function(f) for f in raw_fns]
    module = BytecodeModule(version=version, entry=entry, functions=functions)
    # The entry function must exist.
    module.function(entry)
    return module


def load_module(text: str) -> BytecodeModule:
    """Parse JSON text into a validated module."""
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise BytecodeError(f"invalid JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise BytecodeError("top-level bytecode must be a JSON object")
    return parse_module(data)
