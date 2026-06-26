import { describe, expect, it } from "vitest";
import { parse } from "../src/parser.js";
import { typecheck } from "../src/types.js";
import { TypeError_ } from "../src/errors.js";

function ok(src: string): void {
  typecheck(parse(src));
}
function bad(src: string): void {
  expect(() => typecheck(parse(src))).toThrow(TypeError_);
}

describe("typechecker", () => {
  it("accepts well-typed programs", () => {
    ok(`
      let n: int = 10;
      let s: string = "hi";
      let b: bool = n > 5 && len(s) == 2;
      print(b);
    `);
  });

  it("infers types from initializers", () => {
    ok("let x = 1 + 2; let y = x * 3; print(y);");
  });

  it("checks declared type annotations", () => {
    bad("let x: bool = 1;");
    bad("let x: int = true;");
  });

  it("requires bool conditions", () => {
    bad("if (1) { print(1); }");
    bad("while (\"x\") { print(1); }");
  });

  it("enforces arithmetic operand types", () => {
    bad("let x = true + 1;");
    bad("let x = \"a\" - \"b\";");
  });

  it("allows string concatenation with +", () => {
    ok('let s = "a" + "b"; print(s);');
  });

  it("requires matching types for equality", () => {
    bad('let b = 1 == "x";');
    ok("let b = 1 == 2; print(b);");
  });

  it("checks function arity and argument types", () => {
    bad("fn f(a: int) -> int { return a; } let x = f(1, 2);");
    bad('fn f(a: int) -> int { return a; } let x = f("nope");');
    ok("fn f(a: int) -> int { return a; } let x = f(3); print(x);");
  });

  it("checks return types", () => {
    bad("fn f() -> int { return true; }");
    bad("fn f() -> int { return; }");
    ok("fn f() -> int { return 7; } print(f());");
  });

  it("rejects undefined variables and functions", () => {
    bad("print(undefinedVar);");
    bad("let x = nope(1);");
  });

  it("rejects assignment with mismatched type", () => {
    bad("let x = 1; x = true;");
    ok("let x = 1; x = 2; print(x);");
  });

  it("typechecks builtins", () => {
    ok('let n = len("hello"); let m = max(n, 3); let a = abs(-4); print(a + m);');
    bad("let n = len(5);");
  });

  it("rejects redefining a builtin", () => {
    bad("fn len(s: string) -> int { return 0; }");
  });

  it("rejects printing void", () => {
    bad("fn f() { return; } print(f());");
  });
});
