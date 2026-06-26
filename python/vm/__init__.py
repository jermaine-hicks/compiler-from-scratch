"""MiniC bytecode virtual machine.

Loads JSON bytecode emitted by the TypeScript compiler and executes it.
"""

from .opcodes import Op
from .machine import VM, VMError, run_module, run_source
from .loader import load_module, BytecodeModule, BytecodeFunction, Instr

__all__ = [
    "Op",
    "VM",
    "VMError",
    "run_module",
    "run_source",
    "load_module",
    "BytecodeModule",
    "BytecodeFunction",
    "Instr",
]
