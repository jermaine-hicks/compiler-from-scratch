"""Opcode definitions for the MiniC bytecode VM.

This MUST stay in sync with ts/src/bytecode.ts. Each member's value is the
exact string used in the JSON encoding.
"""

from __future__ import annotations

from enum import Enum

BYTECODE_VERSION = 1


class Op(str, Enum):
    # constants & locals
    PUSH_CONST = "PUSH_CONST"
    LOAD_LOCAL = "LOAD_LOCAL"
    STORE_LOCAL = "STORE_LOCAL"
    POP = "POP"
    DUP = "DUP"

    # arithmetic
    ADD = "ADD"
    SUB = "SUB"
    MUL = "MUL"
    DIV = "DIV"
    MOD = "MOD"
    NEG = "NEG"

    # comparison
    EQ = "EQ"
    NEQ = "NEQ"
    LT = "LT"
    LTE = "LTE"
    GT = "GT"
    GTE = "GTE"

    # logic
    NOT = "NOT"

    # control flow
    JUMP = "JUMP"
    JUMP_IF_FALSE = "JUMP_IF_FALSE"

    # calls
    CALL = "CALL"
    CALL_BUILTIN = "CALL_BUILTIN"
    RET = "RET"

    # io
    PRINT = "PRINT"

    HALT = "HALT"


# Opcodes whose `operand` field is required.
OPS_WITH_OPERAND = frozenset(
    {
        Op.PUSH_CONST,
        Op.LOAD_LOCAL,
        Op.STORE_LOCAL,
        Op.JUMP,
        Op.JUMP_IF_FALSE,
        Op.CALL,
        Op.CALL_BUILTIN,
    }
)
