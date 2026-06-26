/**
 * Codegen tests. These exercise the STUBBED core and therefore FAIL on `main`
 * (the stub throws `NotImplemented`) and PASS on the `solution` branch.
 */
import { describe, expect, it } from "vitest";
import { parse } from "../src/parser.js";
import { typecheck } from "../src/types.js";
import { generate } from "../src/codegen.js";
import { Op, type BytecodeFunction, type BytecodeModule } from "../src/bytecode.js";

function build(src: string): BytecodeModule {
  const program = parse(src);
  typecheck(program);
  return generate(program);
}

function fn(mod: BytecodeModule, name: string): BytecodeFunction {
  const f = mod.functions.find((x) => x.name === name);
  if (!f) throw new Error(`no function ${name}`);
  return f;
}

function ops(f: BytecodeFunction): Op[] {
  return f.instrs.map((i) => i.op);
}

describe("codegen", () => {
  it("produces a module with main as entry and version 1", () => {
    const mod = build("print(1);");
    expect(mod.version).toBe(1);
    expect(mod.entry).toBe("main");
    expect(fn(mod, "main")).toBeDefined();
  });

  it("emits PUSH_CONST + PRINT for print of a literal, and ends with HALT", () => {
    const main = fn(build("print(42);"), "main");
    expect(ops(main)).toContain(Op.PUSH_CONST);
    expect(ops(main)).toContain(Op.PRINT);
    expect(main.instrs.at(-1)!.op).toBe(Op.HALT);
    const push = main.instrs.find((i) => i.op === Op.PUSH_CONST)!;
    expect(push.operand).toBe(42);
  });

  it("allocates local slots for let bindings and uses STORE/LOAD", () => {
    const main = fn(build("let x = 5; print(x);"), "main");
    expect(ops(main)).toContain(Op.STORE_LOCAL);
    expect(ops(main)).toContain(Op.LOAD_LOCAL);
    expect(main.numLocals).toBe(1);
  });

  it("lowers arithmetic to stack opcodes in correct order", () => {
    // 1 + 2 * 3  =>  push1 push2 push3 MUL ADD
    const main = fn(build("print(1 + 2 * 3);"), "main");
    const seq = ops(main).filter(
      (o) => o === Op.PUSH_CONST || o === Op.MUL || o === Op.ADD,
    );
    expect(seq).toEqual([
      Op.PUSH_CONST,
      Op.PUSH_CONST,
      Op.PUSH_CONST,
      Op.MUL,
      Op.ADD,
    ]);
  });

  it("emits NEG for unary minus and NOT for logical not", () => {
    expect(ops(fn(build("print(-5);"), "main"))).toContain(Op.NEG);
    expect(ops(fn(build("print(!true);"), "main"))).toContain(Op.NOT);
  });

  it("lowers if/else with JUMP_IF_FALSE and JUMP", () => {
    const main = fn(
      build("if (true) { print(1); } else { print(2); }"),
      "main",
    );
    expect(ops(main)).toContain(Op.JUMP_IF_FALSE);
    expect(ops(main)).toContain(Op.JUMP);
  });

  it("lowers while loops with a backward JUMP", () => {
    const main = fn(build("let i = 0; while (i < 3) { i = i + 1; }"), "main");
    const jumps = main.instrs.filter((i) => i.op === Op.JUMP);
    // At least one JUMP targets an earlier index (the loop back-edge).
    const back = jumps.some(
      (j) => typeof j.operand === "number" && j.operand < main.instrs.indexOf(j),
    );
    expect(back).toBe(true);
    expect(ops(main)).toContain(Op.JUMP_IF_FALSE);
  });

  it("short-circuits && and ||", () => {
    const main = fn(build("print(true && false);"), "main");
    // Short-circuit lowering uses conditional jumps, not a dedicated AND op.
    expect(ops(main)).toContain(Op.JUMP_IF_FALSE);
  });

  it("compiles a user function with arity and a RET", () => {
    const mod = build("fn add(a: int, b: int) -> int { return a + b; } print(add(2, 3));");
    const add = fn(mod, "add");
    expect(add.arity).toBe(2);
    expect(add.numLocals).toBe(2);
    expect(ops(add)).toContain(Op.ADD);
    expect(ops(add)).toContain(Op.RET);
  });

  it("emits CALL for user functions and CALL_BUILTIN for builtins", () => {
    const mod = build(
      'fn f() -> int { return 1; } let n = len("hi"); print(f() + n);',
    );
    const main = fn(mod, "main");
    const callOps = main.instrs.filter(
      (i) => i.op === Op.CALL || i.op === Op.CALL_BUILTIN,
    );
    const names = callOps.map((i) => i.operand);
    expect(names).toContain("f");
    expect(names).toContain("len");
    const fCall = callOps.find((i) => i.operand === "f")!;
    const lenCall = callOps.find((i) => i.operand === "len")!;
    expect(fCall.op).toBe(Op.CALL);
    expect(lenCall.op).toBe(Op.CALL_BUILTIN);
  });

  it("pushes args left-to-right before a call", () => {
    const mod = build("fn add(a: int, b: int) -> int { return a + b; } print(add(7, 9));");
    const main = fn(mod, "main");
    const consts = main.instrs
      .filter((i) => i.op === Op.PUSH_CONST)
      .map((i) => i.operand);
    expect(consts).toEqual([7, 9]);
  });

  it("produces valid jump targets (within bounds)", () => {
    const main = fn(
      build("let i = 0; while (i < 5) { if (i == 2) { print(i); } i = i + 1; }"),
      "main",
    );
    for (const ins of main.instrs) {
      if (ins.op === Op.JUMP || ins.op === Op.JUMP_IF_FALSE) {
        expect(typeof ins.operand).toBe("number");
        expect(ins.operand as number).toBeGreaterThanOrEqual(0);
        expect(ins.operand as number).toBeLessThanOrEqual(main.instrs.length);
      }
    }
  });
});
