"""The MiniC stack-based virtual machine.

Executes a validated :class:`BytecodeModule`. The VM keeps an explicit call
stack of frames; each frame holds its function, an instruction pointer, a list
of local slots, and an operand stack. This avoids Python recursion limits and
makes the execution model easy to inspect.

Value model:
  * int    -> Python int
  * bool   -> Python bool
  * string -> Python str
  * void   -> None

`print` writes the MiniC textual form (bools as `true`/`false`) followed by a
newline to the configured output.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable, TextIO

from .builtins import BUILTINS
from .loader import BytecodeFunction, BytecodeModule, load_module
from .opcodes import Op


class VMError(Exception):
    """Raised on a runtime fault (stack underflow, div-by-zero, etc.)."""


def _format_value(v: Any) -> str:
    """Render a MiniC value the way `print` should display it."""
    if isinstance(v, bool):
        return "true" if v else "false"
    if v is None:
        return "void"
    return str(v)


@dataclass
class Frame:
    func: BytecodeFunction
    ip: int = 0
    locals: list[Any] = field(default_factory=list)
    stack: list[Any] = field(default_factory=list)

    def push(self, v: Any) -> None:
        self.stack.append(v)

    def pop(self) -> Any:
        if not self.stack:
            raise VMError(f"stack underflow in {self.func.name}")
        return self.stack.pop()


# Maximum number of executed instructions before assuming an infinite loop.
DEFAULT_STEP_LIMIT = 5_000_000


class VM:
    def __init__(
        self,
        module: BytecodeModule,
        *,
        out: TextIO | None = None,
        step_limit: int = DEFAULT_STEP_LIMIT,
    ) -> None:
        self.module = module
        self._fns: dict[str, BytecodeFunction] = {
            f.name: f for f in module.functions
        }
        self.out_lines: list[str] = []
        self._out = out
        self.step_limit = step_limit
        self._binops: dict[Op, Callable[[Any, Any], Any]] = {
            Op.ADD: self._add,
            Op.SUB: lambda a, b: a - b,
            Op.MUL: lambda a, b: a * b,
            Op.DIV: self._div,
            Op.MOD: self._mod,
            Op.EQ: lambda a, b: a == b,
            Op.NEQ: lambda a, b: a != b,
            Op.LT: lambda a, b: a < b,
            Op.LTE: lambda a, b: a <= b,
            Op.GT: lambda a, b: a > b,
            Op.GTE: lambda a, b: a >= b,
        }

    # --- public API ----------------------------------------------------------

    def run(self, entry: str | None = None) -> list[str]:
        """Execute from `entry` (default: the module entry). Returns output
        lines (also accessible via :attr:`out_lines`)."""
        name = entry or self.module.entry
        if name not in self._fns:
            raise VMError(f"entry function {name!r} not found")
        result = self._call(self._fns[name], [])
        # The entry function's RET/HALT value is ignored.
        del result
        return self.out_lines

    @property
    def output(self) -> str:
        return "".join(self.out_lines)

    # --- core interpreter ----------------------------------------------------

    def _call(self, func: BytecodeFunction, args: list[Any]) -> Any:
        if len(args) != func.arity:
            raise VMError(
                f"{func.name}: expected {func.arity} args, got {len(args)}"
            )
        frame = Frame(func=func)
        # Initialize local slots: params first, rest default to None.
        frame.locals = list(args) + [None] * (func.num_locals - func.arity)

        steps = 0
        instrs = func.instrs
        n = len(instrs)

        while frame.ip < n:
            steps += 1
            if steps > self.step_limit:
                raise VMError(
                    f"step limit ({self.step_limit}) exceeded in {func.name}"
                )
            ins = instrs[frame.ip]
            op = ins.op

            # Arithmetic / comparison binops.
            binop = self._binops.get(op)
            if binop is not None:
                b = frame.pop()
                a = frame.pop()
                frame.push(binop(a, b))
                frame.ip += 1
                continue

            if op is Op.PUSH_CONST:
                frame.push(ins.operand)
                frame.ip += 1
            elif op is Op.LOAD_LOCAL:
                frame.push(frame.locals[ins.operand])
                frame.ip += 1
            elif op is Op.STORE_LOCAL:
                frame.locals[ins.operand] = frame.pop()
                frame.ip += 1
            elif op is Op.POP:
                frame.pop()
                frame.ip += 1
            elif op is Op.DUP:
                v = frame.pop()
                frame.push(v)
                frame.push(v)
                frame.ip += 1
            elif op is Op.NEG:
                frame.push(-frame.pop())
                frame.ip += 1
            elif op is Op.NOT:
                frame.push(not frame.pop())
                frame.ip += 1
            elif op is Op.JUMP:
                frame.ip = self._target(ins.operand, n, func)
            elif op is Op.JUMP_IF_FALSE:
                cond = frame.pop()
                if not cond:
                    frame.ip = self._target(ins.operand, n, func)
                else:
                    frame.ip += 1
            elif op is Op.CALL:
                self._do_call(frame, ins.operand)
                frame.ip += 1
            elif op is Op.CALL_BUILTIN:
                self._do_builtin(frame, ins.operand)
                frame.ip += 1
            elif op is Op.PRINT:
                self._emit(_format_value(frame.pop()))
                frame.ip += 1
            elif op is Op.RET:
                return frame.pop() if frame.stack else None
            elif op is Op.HALT:
                return None
            else:  # pragma: no cover - defensive
                raise VMError(f"unhandled opcode {op}")

        # Falling off the end of a function is an implicit void return.
        return None

    # --- helpers -------------------------------------------------------------

    def _do_call(self, frame: Frame, name: Any) -> None:
        # The CALL operand is the callee name; its args are on the stack.
        # Convention: the compiler pushes args left->right, so the rightmost
        # arg is on top. We pop `arity` values and reverse to restore order.
        callee = self._fns.get(name)
        if callee is None:
            raise VMError(f"call to unknown function {name!r}")
        args = [frame.pop() for _ in range(callee.arity)]
        args.reverse()
        result = self._call(callee, args)
        frame.push(result)

    def _do_builtin(self, frame: Frame, name: Any) -> None:
        entry = BUILTINS.get(name)
        if entry is None:
            raise VMError(f"unknown builtin {name!r}")
        arity, impl = entry
        args = [frame.pop() for _ in range(arity)]
        args.reverse()
        frame.push(impl(*args))

    @staticmethod
    def _target(operand: Any, n: int, func: BytecodeFunction) -> int:
        if not isinstance(operand, int) or operand < 0 or operand > n:
            raise VMError(f"invalid jump target {operand!r} in {func.name}")
        return operand

    def _emit(self, line: str) -> None:
        self.out_lines.append(line + "\n")
        if self._out is not None:
            self._out.write(line + "\n")

    # --- arithmetic with runtime checks --------------------------------------

    @staticmethod
    def _add(a: Any, b: Any) -> Any:
        # int+int or string+string (Python's + already does both).
        return a + b

    @staticmethod
    def _div(a: Any, b: Any) -> int:
        if b == 0:
            raise VMError("division by zero")
        # Truncate toward zero (C-like), unlike Python floor division.
        q = abs(a) // abs(b)
        return q if (a < 0) == (b < 0) else -q

    @staticmethod
    def _mod(a: Any, b: Any) -> int:
        if b == 0:
            raise VMError("modulo by zero")
        # Result has the sign of the dividend (C-like).
        r = abs(a) % abs(b)
        return r if a >= 0 else -r


def run_module(module: BytecodeModule, *, out: TextIO | None = None) -> str:
    vm = VM(module, out=out)
    vm.run()
    return vm.output


def run_source(json_text: str, *, out: TextIO | None = None) -> str:
    """Load bytecode JSON and execute it, returning captured output."""
    module = load_module(json_text)
    return run_module(module, out=out)
