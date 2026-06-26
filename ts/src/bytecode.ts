/**
 * The MiniC bytecode / IR format.
 *
 * This is the contract between the TypeScript compiler (producer) and the
 * Python VM (consumer). It is a stack-based instruction set serialized to JSON.
 *
 * A compiled module is a list of functions plus the name of the entry point
 * (always "main"). Each function has a fixed list of local variable slots and a
 * flat array of instructions. Control flow uses absolute instruction indices
 * (jump targets) within a function.
 *
 * Operands are a small JSON value (number | string | boolean | null). The exact
 * meaning per opcode is documented inline below and in README.md.
 *
 * IMPORTANT: keep this format in sync with python/vm/opcodes.py.
 */

export const BYTECODE_VERSION = 1;

export enum Op {
  // --- constants & locals ---
  /** Push an int/string/bool constant (operand = the value). */
  PUSH_CONST = "PUSH_CONST",
  /** Push the value of local slot `operand` (a number). */
  LOAD_LOCAL = "LOAD_LOCAL",
  /** Pop and store into local slot `operand`. */
  STORE_LOCAL = "STORE_LOCAL",
  /** Pop and discard the top of stack. */
  POP = "POP",
  /** Duplicate the top of stack. */
  DUP = "DUP",

  // --- arithmetic (int) ---
  ADD = "ADD", // also string concat when both operands are strings
  SUB = "SUB",
  MUL = "MUL",
  DIV = "DIV", // integer (floor toward zero) division
  MOD = "MOD",
  NEG = "NEG", // unary minus

  // --- comparison -> bool ---
  EQ = "EQ",
  NEQ = "NEQ",
  LT = "LT",
  LTE = "LTE",
  GT = "GT",
  GTE = "GTE",

  // --- logic (bool) ---
  NOT = "NOT",
  // && and || are lowered to jumps for short-circuiting; no AND/OR opcodes.

  // --- control flow (operand = absolute target index in this function) ---
  JUMP = "JUMP",
  JUMP_IF_FALSE = "JUMP_IF_FALSE", // pops a bool; jumps if false

  // --- calls ---
  /** Call user function named `operand`; args are on the stack (left→right). */
  CALL = "CALL",
  /** Call a builtin named `operand`. */
  CALL_BUILTIN = "CALL_BUILTIN",
  /** Return the top of stack (or a pushed null for void). */
  RET = "RET",

  // --- io ---
  /** Pop a value and print it (with trailing newline). */
  PRINT = "PRINT",

  /** Halt the whole program (emitted at the end of main). */
  HALT = "HALT",
}

export type ConstValue = number | string | boolean;
export type Operand = number | string | boolean | null;

export interface Instr {
  op: Op;
  operand?: Operand;
  /** Optional source line for debugging / error messages. */
  line?: number;
}

export interface BytecodeFunction {
  name: string;
  /** Number of parameters; the first `arity` locals are the params. */
  arity: number;
  /** Total number of local variable slots (params + let-bindings). */
  numLocals: number;
  /** Names of locals, indexed by slot — purely informational for debugging. */
  localNames: string[];
  instrs: Instr[];
}

export interface BytecodeModule {
  version: number;
  entry: string; // always "main"
  functions: BytecodeFunction[];
}

/** Serialize a module to a stable, pretty JSON string. */
export function serializeModule(mod: BytecodeModule): string {
  return JSON.stringify(mod, null, 2);
}
