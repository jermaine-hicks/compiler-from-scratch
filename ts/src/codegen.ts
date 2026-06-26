/**
 * Bytecode code generator for MiniC  ***REFERENCE SOLUTION***.
 *
 * =====================================================================
 *  THIS FILE IS THE CORE EXERCISE.
 *
 *  On the `main` branch every code-emitting method below is a STUB that
 *  throws `NotImplemented`. As a result `npm test` FAILS on `main` (by
 *  design), while `npm run typecheck` still PASSES because the types and
 *  signatures are all correct.
 *
 *  This (the `solution` branch) contains the complete reference
 *  implementation, where `npm test` and the full Python end-to-end suite
 *  pass.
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
 * The `emit`, `here`, and `patchJump` helpers on FnContext keep the lowering
 * rules concise. Read the bytecode contract in `bytecode.ts` and the VM in
 * `python/vm/`.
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
    this.genBlock(ctx, fn.body);
    // A void function (or any function that falls off the end) needs a return
    // value so the VM always has something to pop. Push null then RET.
    ctx.emit(Op.PUSH_CONST, null);
    ctx.emit(Op.RET);
    return ctx.finish();
  }

  private genMain(program: Program): BytecodeFunction {
    const ctx = new FnContext("main", 0);
    for (const stmt of program.main) this.genStmt(ctx, stmt);
    ctx.emit(Op.HALT);
    return ctx.finish();
  }

  // ---- statements ---------------------------------------------------------

  private genStmt(ctx: FnContext, stmt: Stmt): void {
    switch (stmt.kind) {
      case "LetStmt": {
        // Evaluate the initializer, then store it into the binding's slot.
        this.genExpr(ctx, stmt.init);
        const slot = ctx.declareLocal(stmt.name);
        ctx.emit(Op.STORE_LOCAL, slot, stmt.pos.line);
        return;
      }
      case "ExprStmt": {
        // An expression used for its effect: evaluate then discard its value.
        this.genExpr(ctx, stmt.expr);
        ctx.emit(Op.POP, undefined, stmt.pos.line);
        return;
      }
      case "IfStmt": {
        this.genExpr(ctx, stmt.cond);
        const jumpToElse = ctx.emit(Op.JUMP_IF_FALSE, 0, stmt.pos.line);
        this.genBlock(ctx, stmt.then);
        if (stmt.else_) {
          // Skip over the else-branch once the then-branch has run.
          const jumpOverElse = ctx.emit(Op.JUMP, 0, stmt.pos.line);
          ctx.patchJump(jumpToElse, ctx.here());
          this.genBlock(ctx, stmt.else_);
          ctx.patchJump(jumpOverElse, ctx.here());
        } else {
          ctx.patchJump(jumpToElse, ctx.here());
        }
        return;
      }
      case "WhileStmt": {
        const loopTop = ctx.here();
        this.genExpr(ctx, stmt.cond);
        const jumpExit = ctx.emit(Op.JUMP_IF_FALSE, 0, stmt.pos.line);
        this.genBlock(ctx, stmt.body);
        ctx.emit(Op.JUMP, loopTop, stmt.pos.line);
        ctx.patchJump(jumpExit, ctx.here());
        return;
      }
      case "ReturnStmt": {
        if (stmt.value) {
          this.genExpr(ctx, stmt.value);
        } else {
          ctx.emit(Op.PUSH_CONST, null, stmt.pos.line);
        }
        ctx.emit(Op.RET, undefined, stmt.pos.line);
        return;
      }
      case "PrintStmt": {
        this.genExpr(ctx, stmt.value);
        ctx.emit(Op.PRINT, undefined, stmt.pos.line);
        return;
      }
      case "Block": {
        this.genBlock(ctx, stmt);
        return;
      }
    }
  }

  private genBlock(ctx: FnContext, block: Block): void {
    for (const s of block.stmts) this.genStmt(ctx, s);
  }

  // ---- expressions --------------------------------------------------------

  /** Emit code that pushes the value of `expr` onto the stack. */
  private genExpr(ctx: FnContext, expr: Expr): void {
    switch (expr.kind) {
      case "IntLiteral":
      case "BoolLiteral":
      case "StringLiteral":
        ctx.emit(Op.PUSH_CONST, expr.value, expr.pos.line);
        return;
      case "Identifier":
        ctx.emit(Op.LOAD_LOCAL, ctx.slotOf(expr.name), expr.pos.line);
        return;
      case "Assign": {
        // `x = e` evaluates to the assigned value, so DUP it before storing.
        this.genExpr(ctx, expr.value);
        ctx.emit(Op.DUP, undefined, expr.pos.line);
        ctx.emit(Op.STORE_LOCAL, ctx.slotOf(expr.name), expr.pos.line);
        return;
      }
      case "Unary": {
        this.genExpr(ctx, expr.operand);
        ctx.emit(expr.op === "-" ? Op.NEG : Op.NOT, undefined, expr.pos.line);
        return;
      }
      case "Binary": {
        if (expr.op === "&&" || expr.op === "||") {
          this.genLogical(ctx, expr.op, expr.left, expr.right, expr.pos.line);
          return;
        }
        this.genExpr(ctx, expr.left);
        this.genExpr(ctx, expr.right);
        ctx.emit(this.binaryOpcode(expr.op), undefined, expr.pos.line);
        return;
      }
      case "Call": {
        for (const arg of expr.args) this.genExpr(ctx, arg);
        ctx.emit(
          this.isBuiltin(expr.callee) ? Op.CALL_BUILTIN : Op.CALL,
          expr.callee,
          expr.pos.line,
        );
        return;
      }
    }
  }

  /**
   * Short-circuit lowering for `&&` / `||`. There is no AND/OR opcode, so we
   * leave a single bool on the stack via conditional jumps:
   *
   *   a && b  ≡  a ? b : false
   *   a || b  ≡  a ? true : b
   */
  private genLogical(
    ctx: FnContext,
    op: "&&" | "||",
    left: Expr,
    right: Expr,
    line: number,
  ): void {
    this.genExpr(ctx, left);
    // Duplicate the left value so we can branch on it without consuming the
    // copy we may want to keep as the result.
    ctx.emit(Op.DUP, undefined, line);
    if (op === "||") {
      // If left is truthy the result is left (true); else fall through to right.
      // JUMP_IF_FALSE jumps when false, so it skips the "discard + eval right".
      ctx.emit(Op.NOT, undefined, line);
    }
    const skipRight = ctx.emit(Op.JUMP_IF_FALSE, 0, line);
    // Reached when we must evaluate the right operand: discard the left copy.
    ctx.emit(Op.POP, undefined, line);
    this.genExpr(ctx, right);
    ctx.patchJump(skipRight, ctx.here());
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
