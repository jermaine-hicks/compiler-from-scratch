/**
 * Bytecode code generator for MiniC  ***STUB ON `main`***.
 *
 * =====================================================================
 *  THIS FILE IS THE CORE EXERCISE.
 *
 *  On the `main` branch every code-emitting method below is a STUB that
 *  throws `NotImplemented`. As a result `npm test` FAILS on `main` (by
 *  design), while `npm run typecheck` still PASSES because the types and
 *  signatures are all correct.
 *
 *  The complete reference implementation lives on the `solution` branch,
 *  where `npm test` and the full Python end-to-end suite pass.
 *
 *  See TASK.md for the full specification and acceptance criteria.
 * =====================================================================
 *
 * Codegen lowers the typechecked AST to a {@link BytecodeModule}:
 *
 *   - Top-level statements become a synthesized `main` function.
 *   - Each `FnDecl` becomes a {@link BytecodeFunction}.
 *   - Local variables (params + `let` bindings) are assigned dense integer
 *     slots; identifiers compile to LOAD_LOCAL / STORE_LOCAL.
 *   - Expressions push exactly one value onto the operand stack.
 *   - `if`/`while` and `&&`/`||` are lowered to JUMP / JUMP_IF_FALSE using
 *     absolute instruction indices (patched after the fact).
 *   - `print(e)` emits the expression then PRINT.
 *   - User calls emit CALL; builtins emit CALL_BUILTIN.
 *   - Every function ends with a RET; `main` ends with HALT.
 *
 * Implementers: replace each `throw new NotImplemented(...)` with real emit
 * logic. The helper `emit`, `here`, and `patchJump` scaffolding is provided so
 * you can focus on the lowering rules. Read the bytecode contract in
 * `bytecode.ts` and the VM in `python/vm/`.
 */

import type {
  BinaryOp,
  Block,
  Expr,
  FnDecl,
  Program,
  Stmt,
} from "./ast.js";
import { CodegenError } from "./errors.js";
import { BUILTIN_NAMES } from "./builtins.js";
import {
  BYTECODE_VERSION,
  type BytecodeFunction,
  type BytecodeModule,
  type Instr,
  Op,
  type Operand,
} from "./bytecode.js";

/** Thrown by stub methods on `main`. The reference solution removes these. */
export class NotImplemented extends Error {
  constructor(what: string) {
    super(`codegen not implemented: ${what}`);
    this.name = "NotImplemented";
  }
}

/**
 * Per-function emission context: the growing instruction list and the local
 * slot table. Provided complete — do not change its shape; the reference
 * solution relies on it.
 */
class FnContext {
  readonly instrs: Instr[] = [];
  private readonly slots = new Map<string, number>();
  readonly localNames: string[] = [];

  constructor(
    readonly name: string,
    readonly arity: number,
  ) {}

  /** Declare (or fetch) a local slot for `name`, returning its index. */
  declareLocal(name: string): number {
    const existing = this.slots.get(name);
    if (existing !== undefined) return existing;
    const idx = this.localNames.length;
    this.slots.set(name, idx);
    this.localNames.push(name);
    return idx;
  }

  /** Look up an existing local slot; throws if undeclared (should not happen
   *  after a successful typecheck). */
  slotOf(name: string): number {
    const idx = this.slots.get(name);
    if (idx === undefined) {
      throw new CodegenError(`internal: local '${name}' has no slot`);
    }
    return idx;
  }

  /** Append an instruction, returning its index. */
  emit(op: Op, operand?: Operand, line?: number): number {
    this.instrs.push({ op, ...(operand !== undefined ? { operand } : {}), ...(line !== undefined ? { line } : {}) });
    return this.instrs.length - 1;
  }

  /** Index of the next instruction to be emitted (a jump target). */
  here(): number {
    return this.instrs.length;
  }

  /** Patch a previously-emitted jump's operand to point at `target`. */
  patchJump(at: number, target: number): void {
    const ins = this.instrs[at];
    if (!ins) throw new CodegenError(`internal: bad patch index ${at}`);
    ins.operand = target;
  }

  finish(): BytecodeFunction {
    return {
      name: this.name,
      arity: this.arity,
      numLocals: this.localNames.length,
      localNames: this.localNames,
      instrs: this.instrs,
    };
  }
}

export class CodeGenerator {
  private readonly userFns: ReadonlySet<string>;

  constructor(program: Program) {
    this.userFns = new Set(program.functions.map((f) => f.name));
  }

  generate(program: Program): BytecodeModule {
    const functions: BytecodeFunction[] = [];
    for (const fn of program.functions) {
      functions.push(this.genFunction(fn));
    }
    functions.push(this.genMain(program));
    return { version: BYTECODE_VERSION, entry: "main", functions };
  }

  // ---- function bodies ----------------------------------------------------

  private genFunction(fn: FnDecl): BytecodeFunction {
    const ctx = new FnContext(fn.name, fn.params.length);
    for (const p of fn.params) ctx.declareLocal(p.name);
    // STUB: emit the body (via genBlock), then a trailing RET. The reference
    // solution lowers `fn.body` here and appends a `push null; RET` for the
    // implicit return of void functions.
    this.genBlock(ctx, fn.body);
    throw new NotImplemented(`function '${fn.name}' body`);
  }

  private genMain(program: Program): BytecodeFunction {
    const ctx = new FnContext("main", 0);
    // STUB: emit each top-level statement (via genStmt), then HALT.
    for (const stmt of program.main) this.genStmt(ctx, stmt);
    throw new NotImplemented("main body");
  }

  // ---- statements ---------------------------------------------------------

  private genStmt(ctx: FnContext, stmt: Stmt): void {
    // The reference solution dispatches on `stmt.kind`; on `main` every arm is
    // a stub. `ctx`/`genExpr` are referenced so the scaffolding typechecks.
    void ctx;
    void this.genExpr;
    switch (stmt.kind) {
      case "LetStmt":
        // STUB: gen init expr, declare slot, STORE_LOCAL.
        throw new NotImplemented("LetStmt");
      case "ExprStmt":
        // STUB: gen expr then POP its result.
        throw new NotImplemented("ExprStmt");
      case "IfStmt":
        // STUB: cond; JUMP_IF_FALSE over then; optional else; patch jumps.
        throw new NotImplemented("IfStmt");
      case "WhileStmt":
        // STUB: loop-top; cond; JUMP_IF_FALSE exit; body; JUMP top; patch.
        throw new NotImplemented("WhileStmt");
      case "ReturnStmt":
        // STUB: gen value (or push null), then RET.
        throw new NotImplemented("ReturnStmt");
      case "PrintStmt":
        // STUB: gen value, then PRINT.
        throw new NotImplemented("PrintStmt");
      case "Block":
        // STUB: gen each statement in order.
        throw new NotImplemented("Block");
    }
  }

  private genBlock(ctx: FnContext, block: Block): void {
    // STUB: the reference solution emits each statement in order.
    for (const s of block.stmts) this.genStmt(ctx, s);
    throw new NotImplemented("Block");
  }

  // ---- expressions --------------------------------------------------------

  /** Emit code that pushes the value of `expr` onto the stack. */
  private genExpr(ctx: FnContext, expr: Expr): void {
    // `ctx` and `binaryOpcode`/`isBuiltin` are referenced by the reference
    // solution; the stub keeps them live so the scaffolding typechecks.
    void ctx;
    void this.binaryOpcode;
    void this.isBuiltin;
    switch (expr.kind) {
      case "IntLiteral":
      case "BoolLiteral":
      case "StringLiteral":
        // STUB: PUSH_CONST the literal value.
        throw new NotImplemented("literal");
      case "Identifier":
        // STUB: LOAD_LOCAL slotOf(name).
        throw new NotImplemented("Identifier");
      case "Assign":
        // STUB: gen value; DUP (expression result); STORE_LOCAL slot.
        throw new NotImplemented("Assign");
      case "Unary":
        // STUB: gen operand; NEG or NOT.
        throw new NotImplemented("Unary");
      case "Binary":
        // STUB: handle && / || via short-circuit jumps; otherwise gen both
        // operands then the matching arithmetic/comparison opcode.
        throw new NotImplemented("Binary");
      case "Call":
        // STUB: gen args left→right; CALL or CALL_BUILTIN by name.
        throw new NotImplemented("Call");
    }
  }

  /** Map a non-logical binary operator to its opcode. */
  private binaryOpcode(op: BinaryOp): Op {
    switch (op) {
      case "+":
        return Op.ADD;
      case "-":
        return Op.SUB;
      case "*":
        return Op.MUL;
      case "/":
        return Op.DIV;
      case "%":
        return Op.MOD;
      case "==":
        return Op.EQ;
      case "!=":
        return Op.NEQ;
      case "<":
        return Op.LT;
      case "<=":
        return Op.LTE;
      case ">":
        return Op.GT;
      case ">=":
        return Op.GTE;
      default:
        throw new CodegenError(`'${op}' is not a direct opcode`);
    }
  }

  /** True if `name` refers to a builtin (CALL_BUILTIN) rather than a user fn. */
  protected isBuiltin(name: string): boolean {
    return BUILTIN_NAMES.has(name) && !this.userFns.has(name);
  }
}

export function generate(program: Program): BytecodeModule {
  return new CodeGenerator(program).generate(program);
}
