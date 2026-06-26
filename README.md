# compiler-from-scratch

A small but real **compiler + virtual machine** for a typed imperative language
called **MiniC**, built across two languages that interoperate through a
documented JSON bytecode format:

| Component | Language | Role |
|-----------|----------|------|
| `ts/`     | TypeScript (Node 22, vitest) | Compiler frontend + backend: lexer → parser → typechecker → bytecode codegen |
| `python/` | Python 3.10 (pytest)         | Stack-based **virtual machine** that loads the JSON bytecode and executes it |
| `examples/` | MiniC + expected output    | Sample programs and their expected runtime output |

The TypeScript compiler emits a JSON **bytecode module**; the Python VM consumes
it. The format is the contract between the two halves and is specified below.

> **This repo is a STUB + REFERENCE training exercise.** On the `main` branch the
> **codegen** stage is left as clearly-specified stubs, so `npm test` FAILS by
> design while `npm run typecheck` PASSES. A complete implementation lives on the
> `solution` branch, where the full TypeScript suite and the Python end-to-end
> tests all pass. See [`TASK.md`](./TASK.md).

---

## The MiniC language

MiniC is statically typed with four types: `int`, `bool`, `string`, and `void`
(function results only).

```
// Recursive factorial.
fn fact(n: int) -> int {
  if (n <= 1) { return 1; }
  return n * fact(n - 1);
}

let i = 1;
while (i <= 6) {
  print(fact(i));
  i = i + 1;
}
```

### Grammar (informal)

```
program    := item*
item       := fnDecl | stmt
fnDecl     := 'fn' IDENT '(' params? ')' ('->' type)? block
params     := param (',' param)*
param      := IDENT ':' type
type       := 'int' | 'bool' | 'string' | 'void'
block      := '{' stmt* '}'
stmt       := letStmt | ifStmt | whileStmt | returnStmt | printStmt
            | block | exprStmt
letStmt    := 'let' IDENT (':' type)? '=' expr ';'
ifStmt     := 'if' '(' expr ')' block ('else' (block | ifStmt))?
whileStmt  := 'while' '(' expr ')' block
returnStmt := 'return' expr? ';'
printStmt  := 'print' '(' expr ')' ';'
exprStmt   := expr ';'
expr       := assignment
assignment := IDENT '=' assignment | logicOr
logicOr    := logicAnd ('||' logicAnd)*
logicAnd   := equality ('&&' equality)*
equality   := comparison (('==' | '!=') comparison)*
comparison := additive (('<' | '<=' | '>' | '>=') additive)*
additive   := multiplicative (('+' | '-') multiplicative)*
multiplicative := unary (('*' | '/' | '%') unary)*
unary      := ('-' | '!') unary | call
call       := IDENT '(' args? ')' | primary
primary    := INT | STRING | 'true' | 'false' | IDENT | '(' expr ')'
```

### Semantics & typing rules

- **Top-level statements** form the body of an implicit `main` function; `fn`
  declarations are hoisted so functions may call each other and recurse.
- `let` infers the binding type from its initializer, or checks it against the
  optional annotation.
- Arithmetic `+ - * / %` require `int` and yield `int`. `+` is overloaded for
  `string + string` concatenation.
- `/` and `%` truncate toward zero (C-style), with the remainder taking the sign
  of the dividend. Division/modulo by zero is a runtime error.
- Comparisons `< <= > >=` require `int` and yield `bool`.
- Equality `== !=` requires both sides to share a type and yields `bool`.
- Logical `&& ||` require `bool`, yield `bool`, and **short-circuit**.
- `if`/`while` conditions must be `bool`.
- Calls check arity and argument types; `return` must match the declared return
  type. Variables must be declared before use.

### Builtins

| Name | Signature | Meaning |
|------|-----------|---------|
| `str(n)`       | `(int) -> string`            | decimal text of an int |
| `str_bool(b)`  | `(bool) -> string`           | `"true"` / `"false"` |
| `len(s)`       | `(string) -> int`            | string length |
| `concat(a, b)` | `(string, string) -> string` | concatenation |
| `abs(n)`       | `(int) -> int`               | absolute value |
| `min(a, b)`    | `(int, int) -> int`          | minimum |
| `max(a, b)`    | `(int, int) -> int`          | maximum |

---

## Bytecode / IR format (the interop contract)

A compiled program is a JSON **module**:

```jsonc
{
  "version": 1,
  "entry": "main",
  "functions": [
    {
      "name": "main",
      "arity": 0,            // number of parameters
      "numLocals": 1,        // total local slots (params + lets)
      "localNames": ["x"],   // informational, indexed by slot
      "instrs": [
        { "op": "PUSH_CONST", "operand": 42 },
        { "op": "STORE_LOCAL", "operand": 0 },
        { "op": "LOAD_LOCAL", "operand": 0 },
        { "op": "PRINT" },
        { "op": "HALT" }
      ]
    }
  ]
}
```

The VM is **stack-based**. Each function has a flat instruction array; control
flow uses **absolute instruction indices** within the function as jump targets.

### Opcodes

| Opcode | Operand | Stack effect |
|--------|---------|--------------|
| `PUSH_CONST`     | value     | push a constant |
| `LOAD_LOCAL`     | slot      | push local `slot` |
| `STORE_LOCAL`    | slot      | pop → local `slot` |
| `POP`            | —         | pop & discard |
| `DUP`            | —         | duplicate top |
| `ADD SUB MUL DIV MOD` | —    | pop `b`, pop `a`, push `a∘b` (`ADD` also concatenates strings) |
| `NEG`            | —         | negate top (int) |
| `EQ NEQ LT LTE GT GTE` | — | pop `b`, pop `a`, push bool |
| `NOT`            | —         | logical not of top (bool) |
| `JUMP`           | target    | set ip = target |
| `JUMP_IF_FALSE`  | target    | pop bool; if false, ip = target |
| `CALL`           | name      | pop `arity` args, call user fn, push result |
| `CALL_BUILTIN`   | name      | pop `arity` args, call builtin, push result |
| `RET`            | —         | return top of stack (or `void`) |
| `PRINT`          | —         | pop & print with trailing newline |
| `HALT`           | —         | stop execution |

`&&` / `||` have **no dedicated opcodes** — the compiler lowers them to
short-circuiting `JUMP_IF_FALSE` / `JUMP` sequences.

Value model: int → JSON number, bool → JSON boolean, string → JSON string,
`void` → `null`. `print` renders bools as `true`/`false`.

The opcode list is mirrored in `ts/src/bytecode.ts` and `python/vm/opcodes.py`;
keep them in sync.

---

## Usage

### Compile (TypeScript)

```bash
cd ts
npm install
npm run typecheck          # passes on every branch
node --experimental-strip-types src/cli.ts ../examples/programs/factorial.mc -o out.json
```

### Run (Python VM)

```bash
cd python
python run_vm.py out.json
```

### One-shot: compile + run

```bash
cd ts && node --experimental-strip-types src/cli.ts ../examples/programs/fizzbuzz.mc -o /tmp/fb.json
cd ../python && python run_vm.py /tmp/fb.json
```

---

## Testing

```bash
# TypeScript: lexer/parser/types pass everywhere; codegen FAILS on main, PASSES on solution
cd ts && npm test

# Python: VM unit tests pass everywhere (hand-written bytecode fixtures);
# e2e tests auto-skip on main (stubbed codegen) and run on solution
cd python && python -m pytest
```

### Branch matrix

| | `npm run typecheck` | `npm test` | `python -m pytest` |
|-|-|-|-|
| **main**     | ✅ pass | ❌ fail (codegen stubbed) | ✅ pass (e2e auto-skipped) |
| **solution** | ✅ pass | ✅ pass | ✅ pass (incl. e2e) |

---

## Repository layout

```
ts/
  src/
    token.ts       lexer tokens
    lexer.ts       tokenizer
    ast.ts         AST node types
    parser.ts      recursive-descent / precedence-climbing parser
    types.ts       static typechecker (complete on all branches)
    builtins.ts    builtin signatures
    bytecode.ts    bytecode/IR format + opcodes
    codegen.ts     >>> STUB on main / complete on solution <<<
    compiler.ts    pipeline (lex → parse → typecheck → codegen)
    cli.ts         command-line compiler
  test/            vitest suites
python/
  vm/
    opcodes.py     opcode enum (mirrors bytecode.ts)
    loader.py      JSON → validated module
    builtins.py    native builtin implementations
    machine.py     the stack VM
  tests/
    fixtures/      hand-written bytecode (VM tests don't need the compiler)
    test_*.py      VM unit tests + e2e (e2e skips on main)
  run_vm.py        command-line VM runner
examples/
  programs/*.mc    sample MiniC programs
  expected/*.txt   their expected output
```
