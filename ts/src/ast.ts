/**
 * Abstract Syntax Tree node definitions for MiniC.
 *
 * A program is a list of top-level items: function declarations and statements.
 * Statements run in an implicit `main` scope; functions may be called from
 * anywhere (they are hoisted during codegen).
 */

import type { Position } from "./token.js";

// ---------------------------------------------------------------------------
// Types (used by the typechecker and for function signatures)
// ---------------------------------------------------------------------------

export type TypeName = "int" | "bool" | "string" | "void";

export interface TypeNode {
  kind: "Type";
  name: TypeName;
  pos: Position;
}

// ---------------------------------------------------------------------------
// Expressions
// ---------------------------------------------------------------------------

export type Expr =
  | IntLiteral
  | BoolLiteral
  | StringLiteral
  | Identifier
  | Unary
  | Binary
  | Call
  | Assign;

export interface IntLiteral {
  kind: "IntLiteral";
  value: number;
  pos: Position;
}

export interface BoolLiteral {
  kind: "BoolLiteral";
  value: boolean;
  pos: Position;
}

export interface StringLiteral {
  kind: "StringLiteral";
  value: string;
  pos: Position;
}

export interface Identifier {
  kind: "Identifier";
  name: string;
  pos: Position;
}

export type UnaryOp = "-" | "!";

export interface Unary {
  kind: "Unary";
  op: UnaryOp;
  operand: Expr;
  pos: Position;
}

export type BinaryOp =
  | "+"
  | "-"
  | "*"
  | "/"
  | "%"
  | "=="
  | "!="
  | "<"
  | "<="
  | ">"
  | ">="
  | "&&"
  | "||";

export interface Binary {
  kind: "Binary";
  op: BinaryOp;
  left: Expr;
  right: Expr;
  pos: Position;
}

export interface Call {
  kind: "Call";
  callee: string;
  args: Expr[];
  pos: Position;
}

/** Assignment as an expression: `x = e` evaluates to the assigned value. */
export interface Assign {
  kind: "Assign";
  name: string;
  value: Expr;
  pos: Position;
}

// ---------------------------------------------------------------------------
// Statements
// ---------------------------------------------------------------------------

export type Stmt =
  | LetStmt
  | ExprStmt
  | IfStmt
  | WhileStmt
  | ReturnStmt
  | PrintStmt
  | Block;

export interface LetStmt {
  kind: "LetStmt";
  name: string;
  /** Optional declared type annotation; if absent it is inferred. */
  declaredType?: TypeName;
  init: Expr;
  pos: Position;
}

export interface ExprStmt {
  kind: "ExprStmt";
  expr: Expr;
  pos: Position;
}

export interface IfStmt {
  kind: "IfStmt";
  cond: Expr;
  then: Block;
  else_?: Block;
  pos: Position;
}

export interface WhileStmt {
  kind: "WhileStmt";
  cond: Expr;
  body: Block;
  pos: Position;
}

export interface ReturnStmt {
  kind: "ReturnStmt";
  value?: Expr;
  pos: Position;
}

export interface PrintStmt {
  kind: "PrintStmt";
  value: Expr;
  pos: Position;
}

export interface Block {
  kind: "Block";
  stmts: Stmt[];
  pos: Position;
}

// ---------------------------------------------------------------------------
// Functions & Program
// ---------------------------------------------------------------------------

export interface Param {
  name: string;
  type: TypeName;
  pos: Position;
}

export interface FnDecl {
  kind: "FnDecl";
  name: string;
  params: Param[];
  returnType: TypeName;
  body: Block;
  pos: Position;
}

export interface Program {
  kind: "Program";
  functions: FnDecl[];
  /** Top-level statements form the body of the implicit `main`. */
  main: Stmt[];
  pos: Position;
}
