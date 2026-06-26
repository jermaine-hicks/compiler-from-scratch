"""Tests for bytecode loading and validation."""

from __future__ import annotations

import json

import pytest

from vm.loader import BytecodeError, load_module, parse_module
from vm.opcodes import Op


def minimal(**overrides):
    base = {
        "version": 1,
        "entry": "main",
        "functions": [
            {
                "name": "main",
                "arity": 0,
                "numLocals": 0,
                "localNames": [],
                "instrs": [{"op": "HALT"}],
            }
        ],
    }
    base.update(overrides)
    return base


def test_load_valid_module():
    mod = load_module(json.dumps(minimal()))
    assert mod.entry == "main"
    assert mod.function("main").instrs[0].op is Op.HALT


def test_rejects_bad_json():
    with pytest.raises(BytecodeError, match="invalid JSON"):
        load_module("{not json")


def test_rejects_non_object_top_level():
    with pytest.raises(BytecodeError, match="must be a JSON object"):
        load_module("[1, 2, 3]")


def test_rejects_wrong_version():
    with pytest.raises(BytecodeError, match="unsupported bytecode version"):
        parse_module(minimal(version=99))


def test_rejects_unknown_opcode():
    bad = minimal()
    bad["functions"][0]["instrs"] = [{"op": "FLOOMP"}]
    with pytest.raises(BytecodeError, match="unknown opcode"):
        parse_module(bad)


def test_rejects_missing_operand():
    bad = minimal()
    bad["functions"][0]["instrs"] = [{"op": "PUSH_CONST"}]
    with pytest.raises(BytecodeError, match="requires an operand"):
        parse_module(bad)


def test_rejects_empty_functions():
    with pytest.raises(BytecodeError, match="no functions"):
        parse_module(minimal(functions=[]))


def test_rejects_missing_entry_function():
    with pytest.raises(BytecodeError, match="no such function"):
        parse_module(minimal(entry="ghost"))


def test_accepts_snake_case_keys():
    # Loader tolerates both camelCase and snake_case for num_locals/local_names.
    data = {
        "version": 1,
        "entry": "main",
        "functions": [
            {
                "name": "main",
                "arity": 0,
                "num_locals": 1,
                "local_names": ["x"],
                "instrs": [{"op": "HALT"}],
            }
        ],
    }
    mod = parse_module(data)
    assert mod.function("main").num_locals == 1
