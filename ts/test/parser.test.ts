import { describe, expect, it } from "vitest";
import { parse } from "../src/parser.js";
import { ParseError } from "../src/errors.js";
import type { Binary, ExprStmt, FnDecl, LetStmt } from "../src/ast.js";

describe("parser", () => {
  it("parses a let binding with annotation", () => {
    const p = parse("let x: int = 1 + 2;");
    const let_ = p.main[0] as LetStmt;
    expect(let_.kind).toBe("LetStmt");
    expect(let_.name).toBe("x");
    expect(let_.declaredType).toBe("int");
    expect(let_.init.kind).toBe("Binary");
  });

  it("respects arithmetic precedence (* before +)", () => {
    const p = parse("1 + 2 * 3;");
    const e = (p.main[0] as ExprStmt).expr as Binary;
    expect(e.op).toBe("+");
    expect((e.right as Binary).op).toBe("*");
  });

  it("makes additive operators left-associative", () => {
    const p = parse("1 - 2 - 3;");
    const e = (p.main[0] as ExprStmt).expr as Binary;
    // (1 - 2) - 3
    expect(e.op).toBe("-");
    expect((e.left as Binary).op).toBe("-");
  });

  it("parses comparison and logical operators with correct nesting", () => {
    const p = parse("1 < 2 && 3 == 3;");
    const e = (p.main[0] as ExprStmt).expr as Binary;
    expect(e.op).toBe("&&");
    expect((e.left as Binary).op).toBe("<");
    expect((e.right as Binary).op).toBe("==");
  });

  it("parses assignment as right-associative expression", () => {
    const p = parse("x = y = 5;");
    const e = (p.main[0] as ExprStmt).expr;
    expect(e.kind).toBe("Assign");
    if (e.kind === "Assign") {
      expect(e.name).toBe("x");
      expect(e.value.kind).toBe("Assign");
    }
  });

  it("parses function declarations with params and return type", () => {
    const p = parse("fn add(a: int, b: int) -> int { return a + b; }");
    expect(p.functions).toHaveLength(1);
    const fn = p.functions[0] as FnDecl;
    expect(fn.name).toBe("add");
    expect(fn.params.map((x) => [x.name, x.type])).toEqual([
      ["a", "int"],
      ["b", "int"],
    ]);
    expect(fn.returnType).toBe("int");
  });

  it("defaults return type to void", () => {
    const p = parse("fn greet() { print(\"hi\"); }");
    expect(p.functions[0]!.returnType).toBe("void");
  });

  it("parses if/else-if/else chains", () => {
    const p = parse(`
      if (x > 0) { print(1); }
      else if (x < 0) { print(2); }
      else { print(3); }
    `);
    const ifStmt = p.main[0];
    expect(ifStmt.kind).toBe("IfStmt");
  });

  it("parses while loops and calls", () => {
    const p = parse("while (i < 10) { i = add(i, 1); }");
    expect(p.main[0]!.kind).toBe("WhileStmt");
  });

  it("parses calls with zero and many arguments", () => {
    const p = parse("f(); g(1, 2, 3);");
    const a = (p.main[0] as ExprStmt).expr;
    const b = (p.main[1] as ExprStmt).expr;
    expect(a.kind).toBe("Call");
    expect(b.kind).toBe("Call");
    if (b.kind === "Call") expect(b.args).toHaveLength(3);
  });

  it("rejects missing semicolons", () => {
    expect(() => parse("let x = 1")).toThrow(ParseError);
  });

  it("rejects unbalanced parentheses", () => {
    expect(() => parse("let x = (1 + 2;")).toThrow(ParseError);
  });

  it("rejects unknown type names", () => {
    expect(() => parse("let x: float = 1;")).toThrow(ParseError);
  });
});
