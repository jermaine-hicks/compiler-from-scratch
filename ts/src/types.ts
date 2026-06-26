/**
 * The static typechecker for MiniC.
 *
 * MiniC is statically typed with four types: `int`, `bool`, `string`, and
 * `void` (function results only). The checker is fully implemented and runs on
 * both `main` and the `solution` branch — only codegen is stubbed.
 *
 * Rules enforced:
 *   - `let` bindings infer their type from the initializer, or check against a
 *     declared annotation.
 *   - Arithmetic operators (`+ - * / %`) require `int` operands and yield `int`.
 *     (`+` is also overloaded for `string` concatenation.)
 *   - Comparison operators (`< <= > >=`) require `int` and yield `bool`.
 *   - Equality (`== !=`) requires both sides to share a type and yields `bool`.
 *   - Logical operators (`&& ||`) require `bool` and yield `bool`.
 *   - `if`/`while` conditions must be `bool`.
 *   - Function calls check arity and argument types; `return` must match the
 *     declared return type.
 *   - Variables must be declared before use; assignment must match the
 *     variable's type.
 */

import type {
  BinaryOp,
  Expr,
  FnDecl,
  Program,
  Stmt,
  TypeName,
} from "./ast.js";
import { TypeError_ } from "./errors.js";
import { BUILTIN_SIGNATURES } from "./builtins.js";

export interface FnSignature {
  params: TypeName[];
  returnType: TypeName;
}

class Scope {
  private readonly vars = new Map<string, TypeName>();
  constructor(private readonly parent?: Scope) {}

  declare(name: string, type: TypeName): void {
    this.vars.set(name, type);
  }

  lookup(name: string): TypeName | undefined {
    return this.vars.get(name) ?? this.parent?.lookup(name);
  }

  child(): Scope {
    return new Scope(this);
  }
}

export class TypeChecker {
  private readonly functions = new Map<string, FnSignature>();

  check(program: Program): void {
    // Hoist function signatures so functions can call each other / recurse.
    for (const fn of program.functions) {
      if (this.functions.has(fn.name)) {
        throw new TypeError_(`duplicate function '${fn.name}'`, fn.pos);
      }
      if (BUILTIN_SIGNATURES[fn.name]) {
        throw new TypeError_(
          `cannot redefine builtin '${fn.name}'`,
          fn.pos,
        );
      }
      this.functions.set(fn.name, {
        params: fn.params.map((p) => p.type),
        returnType: fn.returnType,
      });
    }

    for (const fn of program.functions) {
      this.checkFunction(fn);
    }

    // Top-level statements run in main scope; void return context.
    const mainScope = new Scope();
    for (const stmt of program.main) {
      this.checkStmt(stmt, mainScope, "void");
    }
  }

  private checkFunction(fn: FnDecl): void {
    const scope = new Scope();
    for (const p of fn.params) {
      if (p.type === "void") {
        throw new TypeError_(
          `parameter '${p.name}' cannot have type void`,
          p.pos,
        );
      }
      scope.declare(p.name, p.type);
    }
    for (const stmt of fn.body.stmts) {
      this.checkStmt(stmt, scope, fn.returnType);
    }
  }

  private checkStmt(stmt: Stmt, scope: Scope, returnType: TypeName): void {
    switch (stmt.kind) {
      case "LetStmt": {
        const initType = this.checkExpr(stmt.init, scope);
        if (initType === "void") {
          throw new TypeError_(
            `cannot bind '${stmt.name}' to a void expression`,
            stmt.pos,
          );
        }
        if (stmt.declaredType && stmt.declaredType !== initType) {
          throw new TypeError_(
            `type mismatch in let '${stmt.name}': declared ${stmt.declaredType}, got ${initType}`,
            stmt.pos,
          );
        }
        scope.declare(stmt.name, stmt.declaredType ?? initType);
        return;
      }
      case "ExprStmt":
        this.checkExpr(stmt.expr, scope);
        return;
      case "IfStmt": {
        const c = this.checkExpr(stmt.cond, scope);
        if (c !== "bool") {
          throw new TypeError_(
            `if condition must be bool, got ${c}`,
            stmt.cond.pos,
          );
        }
        this.checkBlock(stmt.then, scope.child(), returnType);
        if (stmt.else_) this.checkBlock(stmt.else_, scope.child(), returnType);
        return;
      }
      case "WhileStmt": {
        const c = this.checkExpr(stmt.cond, scope);
        if (c !== "bool") {
          throw new TypeError_(
            `while condition must be bool, got ${c}`,
            stmt.cond.pos,
          );
        }
        this.checkBlock(stmt.body, scope.child(), returnType);
        return;
      }
      case "ReturnStmt": {
        if (stmt.value === undefined) {
          if (returnType !== "void") {
            throw new TypeError_(
              `must return a ${returnType} value`,
              stmt.pos,
            );
          }
          return;
        }
        const vt = this.checkExpr(stmt.value, scope);
        if (vt !== returnType) {
          throw new TypeError_(
            `return type mismatch: expected ${returnType}, got ${vt}`,
            stmt.pos,
          );
        }
        return;
      }
      case "PrintStmt": {
        const t = this.checkExpr(stmt.value, scope);
        if (t === "void") {
          throw new TypeError_("cannot print a void value", stmt.pos);
        }
        return;
      }
      case "Block":
        this.checkBlock(stmt, scope.child(), returnType);
        return;
    }
  }

  private checkBlock(
    block: { stmts: Stmt[] },
    scope: Scope,
    returnType: TypeName,
  ): void {
    for (const s of block.stmts) this.checkStmt(s, scope, returnType);
  }

  private checkExpr(expr: Expr, scope: Scope): TypeName {
    switch (expr.kind) {
      case "IntLiteral":
        return "int";
      case "BoolLiteral":
        return "bool";
      case "StringLiteral":
        return "string";
      case "Identifier": {
        const t = scope.lookup(expr.name);
        if (!t) {
          throw new TypeError_(
            `undefined variable '${expr.name}'`,
            expr.pos,
          );
        }
        return t;
      }
      case "Assign": {
        const declared = scope.lookup(expr.name);
        if (!declared) {
          throw new TypeError_(
            `assignment to undefined variable '${expr.name}'`,
            expr.pos,
          );
        }
        const vt = this.checkExpr(expr.value, scope);
        if (vt !== declared) {
          throw new TypeError_(
            `cannot assign ${vt} to variable '${expr.name}' of type ${declared}`,
            expr.pos,
          );
        }
        return declared;
      }
      case "Unary": {
        const t = this.checkExpr(expr.operand, scope);
        if (expr.op === "-") {
          if (t !== "int") {
            throw new TypeError_(
              `unary '-' requires int, got ${t}`,
              expr.pos,
            );
          }
          return "int";
        }
        // '!'
        if (t !== "bool") {
          throw new TypeError_(`unary '!' requires bool, got ${t}`, expr.pos);
        }
        return "bool";
      }
      case "Binary":
        return this.checkBinary(expr.op, expr.left, expr.right, scope, expr.pos);
      case "Call": {
        const builtin = BUILTIN_SIGNATURES[expr.callee];
        const sig = builtin ?? this.functions.get(expr.callee);
        if (!sig) {
          throw new TypeError_(
            `call to undefined function '${expr.callee}'`,
            expr.pos,
          );
        }
        if (sig.params.length !== expr.args.length) {
          throw new TypeError_(
            `function '${expr.callee}' expects ${sig.params.length} args, got ${expr.args.length}`,
            expr.pos,
          );
        }
        for (let i = 0; i < expr.args.length; i++) {
          const at = this.checkExpr(expr.args[i]!, scope);
          const pt = sig.params[i]!;
          if (at !== pt) {
            throw new TypeError_(
              `argument ${i + 1} to '${expr.callee}': expected ${pt}, got ${at}`,
              expr.args[i]!.pos,
            );
          }
        }
        return sig.returnType;
      }
    }
  }

  private checkBinary(
    op: BinaryOp,
    leftExpr: Expr,
    rightExpr: Expr,
    scope: Scope,
    pos: import("./token.js").Position,
  ): TypeName {
    const l = this.checkExpr(leftExpr, scope);
    const r = this.checkExpr(rightExpr, scope);

    switch (op) {
      case "+":
        // Overloaded: int+int -> int, string+string -> string.
        if (l === "int" && r === "int") return "int";
        if (l === "string" && r === "string") return "string";
        throw new TypeError_(
          `'+' requires (int, int) or (string, string), got (${l}, ${r})`,
          pos,
        );
      case "-":
      case "*":
      case "/":
      case "%":
        if (l !== "int" || r !== "int") {
          throw new TypeError_(
            `'${op}' requires int operands, got (${l}, ${r})`,
            pos,
          );
        }
        return "int";
      case "<":
      case "<=":
      case ">":
      case ">=":
        if (l !== "int" || r !== "int") {
          throw new TypeError_(
            `'${op}' requires int operands, got (${l}, ${r})`,
            pos,
          );
        }
        return "bool";
      case "==":
      case "!=":
        if (l !== r) {
          throw new TypeError_(
            `'${op}' requires operands of the same type, got (${l}, ${r})`,
            pos,
          );
        }
        if (l === "void") {
          throw new TypeError_(`cannot compare void values`, pos);
        }
        return "bool";
      case "&&":
      case "||":
        if (l !== "bool" || r !== "bool") {
          throw new TypeError_(
            `'${op}' requires bool operands, got (${l}, ${r})`,
            pos,
          );
        }
        return "bool";
    }
  }
}

export function typecheck(program: Program): void {
  new TypeChecker().check(program);
}
