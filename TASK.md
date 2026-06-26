# TASK — Implement the MiniC bytecode code generator

## The exercise

The MiniC compiler is complete **except for code generation**. On the `main`
branch, every code-emitting method in `ts/src/codegen.ts` is a stub that throws
`NotImplemented`. Your job is to implement codegen so that the compiler lowers a
typechecked AST into the JSON bytecode format documented in `README.md`, which
the Python VM can then execute.

When you are done:

- `npm run typecheck` passes (it already does).
- `npm test` passes — including `ts/test/codegen.test.ts`.
- `python -m pytest` passes **including** the end-to-end suite in
  `python/tests/test_e2e.py` (which auto-skips while codegen is stubbed).

A complete reference implementation exists on the `solution` branch. Try it
yourself on `main` first.

## What is already done (do not rewrite)

- **Lexer** (`lexer.ts`) — full tokenizer with comments, strings, positions.
- **Parser** (`parser.ts`) — recursive descent with operator precedence.
- **Typechecker** (`types.ts`) — complete; runs before codegen, so by the time
  your code runs the program is known to be well-typed.
- **Bytecode format** (`bytecode.ts`) — opcodes, instruction/module shapes,
  serializer. The `FnContext` helper (slot table, `emit`, `here`, `patchJump`)
  is provided complete.
- **Python VM** (`python/vm/`) — loader, builtins, and the stack machine are all
  implemented and tested against hand-written bytecode fixtures.

## What you must implement

Fill in the stubbed methods in `ts/src/codegen.ts`:

1. **`genMain`** — emit each top-level statement, then a final `HALT`.
2. **`genFunction`** — emit the body, then a trailing `RET`. For a `void`
   function that may fall off the end, push `null` then `RET` so the VM always
   has a return value.
3. **`genStmt` / `genBlock`** — lower each statement kind:
   - `LetStmt`: gen the initializer, declare a local slot, `STORE_LOCAL`.
   - `ExprStmt`: gen the expression, then `POP` its result.
   - `IfStmt`: gen cond, `JUMP_IF_FALSE` past the `then`; if there is an `else`,
     emit a `JUMP` over it after the `then`. Patch both targets with `patchJump`.
   - `WhileStmt`: record the loop-top index, gen cond, `JUMP_IF_FALSE` to exit,
     gen body, `JUMP` back to top, then patch the exit.
   - `ReturnStmt`: gen the value (or push `null` for a bare `return`), then `RET`.
   - `PrintStmt`: gen the value, then `PRINT`.
   - `Block`: gen each statement in order.
4. **`genExpr`** — push exactly one value:
   - Literals → `PUSH_CONST`.
   - `Identifier` → `LOAD_LOCAL slotOf(name)`.
   - `Assign` → gen value, `DUP` (so the assignment expression yields the value),
     `STORE_LOCAL slot`.
   - `Unary` → gen operand, then `NEG` or `NOT`.
   - `Binary`:
     - `&&` / `||` → short-circuit with `JUMP_IF_FALSE` / `JUMP` (no AND/OR
       opcode exists). Result must be a bool on the stack.
     - otherwise → gen left, gen right, emit `binaryOpcode(op)`.
   - `Call` → gen args left→right, then `CALL name` (user fn) or
     `CALL_BUILTIN name` (use `isBuiltin`).

## Acceptance criteria

- [ ] `cd ts && npm run typecheck` — passes.
- [ ] `cd ts && npm test` — all suites pass (lexer, parser, types, **codegen**).
- [ ] `cd python && python -m pytest` — all pass, including `test_e2e.py`
      (no longer skipped) and the `examples/` programs matching their expected
      output.
- [ ] Jump targets are absolute, in-bounds instruction indices.
- [ ] Recursion works (`fact`, `fib` in the e2e suite).

## Hints

- Slots are assigned densely via `FnContext.declareLocal`. A `let` for a name
  already in scope reuses its slot (the typechecker guarantees no shadowing
  bugs across the simple scope model).
- For `if` without `else`, a single `JUMP_IF_FALSE` to the instruction after the
  `then` block suffices — no extra `JUMP` is needed.
- Patch jumps **after** emitting the code they skip over, using `here()` to read
  the current target index.
- The VM pops call arguments and reverses them, so emit args in source order
  (left to right).
