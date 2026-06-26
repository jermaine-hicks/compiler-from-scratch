"""Unit tests for the VM core, driven by hand-written bytecode.

These do NOT depend on the (stubbed) TypeScript codegen, so they pass on both
`main` and `solution`.
"""

from __future__ import annotations

import pytest

from vm import VM, VMError
from vm.loader import (
    BytecodeFunction,
    BytecodeModule,
    Instr,
    parse_module,
)
from vm.opcodes import Op


def make_main(instrs: list[Instr], num_locals: int = 0) -> BytecodeModule:
    fn = BytecodeFunction(
        name="main",
        arity=0,
        num_locals=num_locals,
        local_names=[f"l{i}" for i in range(num_locals)],
        instrs=instrs,
    )
    return BytecodeModule(version=1, entry="main", functions=[fn])


def run(instrs: list[Instr], num_locals: int = 0) -> str:
    vm = VM(make_main(instrs, num_locals))
    vm.run()
    return vm.output


def i(op: Op, operand=None) -> Instr:
    return Instr(op=op, operand=operand)


class TestArithmetic:
    def test_add(self):
        out = run([
            i(Op.PUSH_CONST, 2),
            i(Op.PUSH_CONST, 3),
            i(Op.ADD),
            i(Op.PRINT),
            i(Op.HALT),
        ])
        assert out == "5\n"

    def test_precedence_via_stack(self):
        # 1 + 2 * 3 == 7
        out = run([
            i(Op.PUSH_CONST, 1),
            i(Op.PUSH_CONST, 2),
            i(Op.PUSH_CONST, 3),
            i(Op.MUL),
            i(Op.ADD),
            i(Op.PRINT),
            i(Op.HALT),
        ])
        assert out == "7\n"

    def test_subtraction_order(self):
        # a - b: a pushed first, b second
        out = run([
            i(Op.PUSH_CONST, 10),
            i(Op.PUSH_CONST, 3),
            i(Op.SUB),
            i(Op.PRINT),
            i(Op.HALT),
        ])
        assert out == "7\n"

    def test_truncating_division(self):
        for a, b, expected in [(7, 2, 3), (-7, 2, -3), (7, -2, -3), (-7, -2, 3)]:
            out = run([
                i(Op.PUSH_CONST, a),
                i(Op.PUSH_CONST, b),
                i(Op.DIV),
                i(Op.PRINT),
                i(Op.HALT),
            ])
            assert out == f"{expected}\n", (a, b)

    def test_modulo_sign_of_dividend(self):
        for a, b, expected in [(7, 3, 1), (-7, 3, -1), (7, -3, 1)]:
            out = run([
                i(Op.PUSH_CONST, a),
                i(Op.PUSH_CONST, b),
                i(Op.MOD),
                i(Op.PRINT),
                i(Op.HALT),
            ])
            assert out == f"{expected}\n", (a, b)

    def test_negation(self):
        out = run([
            i(Op.PUSH_CONST, 5),
            i(Op.NEG),
            i(Op.PRINT),
            i(Op.HALT),
        ])
        assert out == "-5\n"

    def test_division_by_zero(self):
        with pytest.raises(VMError, match="division by zero"):
            run([
                i(Op.PUSH_CONST, 1),
                i(Op.PUSH_CONST, 0),
                i(Op.DIV),
                i(Op.HALT),
            ])

    def test_modulo_by_zero(self):
        with pytest.raises(VMError, match="modulo by zero"):
            run([
                i(Op.PUSH_CONST, 1),
                i(Op.PUSH_CONST, 0),
                i(Op.MOD),
                i(Op.HALT),
            ])


class TestComparisonAndLogic:
    def test_comparisons(self):
        cases = [
            (Op.LT, 1, 2, "true"),
            (Op.LT, 2, 2, "false"),
            (Op.LTE, 2, 2, "true"),
            (Op.GT, 3, 2, "true"),
            (Op.GTE, 1, 2, "false"),
            (Op.EQ, 4, 4, "true"),
            (Op.NEQ, 4, 5, "true"),
        ]
        for op, a, b, expected in cases:
            out = run([
                i(Op.PUSH_CONST, a),
                i(Op.PUSH_CONST, b),
                i(op),
                i(Op.PRINT),
                i(Op.HALT),
            ])
            assert out == f"{expected}\n", (op, a, b)

    def test_not(self):
        out = run([
            i(Op.PUSH_CONST, True),
            i(Op.NOT),
            i(Op.PRINT),
            i(Op.HALT),
        ])
        assert out == "false\n"

    def test_string_equality(self):
        out = run([
            i(Op.PUSH_CONST, "abc"),
            i(Op.PUSH_CONST, "abc"),
            i(Op.EQ),
            i(Op.PRINT),
            i(Op.HALT),
        ])
        assert out == "true\n"


class TestLocals:
    def test_store_and_load(self):
        out = run(
            [
                i(Op.PUSH_CONST, 42),
                i(Op.STORE_LOCAL, 0),
                i(Op.LOAD_LOCAL, 0),
                i(Op.PRINT),
                i(Op.HALT),
            ],
            num_locals=1,
        )
        assert out == "42\n"

    def test_dup(self):
        out = run([
            i(Op.PUSH_CONST, 9),
            i(Op.DUP),
            i(Op.ADD),
            i(Op.PRINT),
            i(Op.HALT),
        ])
        assert out == "18\n"

    def test_pop_discards(self):
        out = run([
            i(Op.PUSH_CONST, 1),
            i(Op.PUSH_CONST, 2),
            i(Op.POP),
            i(Op.PRINT),
            i(Op.HALT),
        ])
        assert out == "1\n"


class TestControlFlow:
    def test_jump_if_false_taken(self):
        # if (false) print(1) else print(2)
        out = run([
            i(Op.PUSH_CONST, False),
            i(Op.JUMP_IF_FALSE, 5),
            i(Op.PUSH_CONST, 1),
            i(Op.PRINT),
            i(Op.JUMP, 7),
            i(Op.PUSH_CONST, 2),
            i(Op.PRINT),
            i(Op.HALT),
        ])
        assert out == "2\n"

    def test_jump_if_false_not_taken(self):
        out = run([
            i(Op.PUSH_CONST, True),
            i(Op.JUMP_IF_FALSE, 5),
            i(Op.PUSH_CONST, 1),
            i(Op.PRINT),
            i(Op.JUMP, 7),
            i(Op.PUSH_CONST, 2),
            i(Op.PRINT),
            i(Op.HALT),
        ])
        assert out == "1\n"

    def test_invalid_jump_target(self):
        with pytest.raises(VMError, match="invalid jump target"):
            run([
                i(Op.PUSH_CONST, False),
                i(Op.JUMP_IF_FALSE, 999),
                i(Op.HALT),
            ])

    def test_step_limit_guards_infinite_loop(self):
        vm = VM(make_main([i(Op.JUMP, 0), i(Op.HALT)]), step_limit=1000)
        with pytest.raises(VMError, match="step limit"):
            vm.run()


class TestStackFaults:
    def test_stack_underflow(self):
        with pytest.raises(VMError, match="underflow"):
            run([i(Op.ADD), i(Op.HALT)])


class TestFixtures:
    """Run the JSON fixture programs end-to-end through the loader + VM."""

    def test_arithmetic_fixture(self, fixture):
        assert fixture("arithmetic.json") == "7\n"

    def test_loop_sum_fixture(self, fixture):
        # sum of 1..5 = 15
        assert fixture("loop_sum.json") == "15\n"

    def test_call_add_fixture(self, fixture):
        assert fixture("call_add.json") == "16\n"

    def test_builtins_strings_fixture(self, fixture):
        # concat -> "hello, world", len -> 12, abs(-42) as str -> "42"
        assert fixture("builtins_strings.json") == "hello, world\n12\n42\n"


def test_parse_module_roundtrip():
    data = {
        "version": 1,
        "entry": "main",
        "functions": [
            {
                "name": "main",
                "arity": 0,
                "numLocals": 0,
                "localNames": [],
                "instrs": [{"op": "PUSH_CONST", "operand": 1}, {"op": "HALT"}],
            }
        ],
    }
    mod = parse_module(data)
    assert mod.function("main").instrs[0].op is Op.PUSH_CONST
