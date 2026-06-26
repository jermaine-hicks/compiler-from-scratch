/**
 * Top-level compiler pipeline: source text -> bytecode module.
 *
 *   compile(src) = serialize( codegen( typecheck( parse( lex(src) ) ) ) )
 *
 * The phases are exposed individually for testing.
 */

import type { Program } from "./ast.js";
import type { BytecodeModule } from "./bytecode.js";
import { serializeModule } from "./bytecode.js";
import { generate } from "./codegen.js";
import { parse } from "./parser.js";
import { typecheck } from "./types.js";

export interface CompileResult {
  program: Program;
  module: BytecodeModule;
  json: string;
}

/** Run the full pipeline and return the bytecode module + its JSON form. */
export function compile(src: string): CompileResult {
  const program = parse(src);
  typecheck(program);
  const module = generate(program);
  const json = serializeModule(module);
  return { program, module, json };
}

/** Convenience: just the serialized JSON. */
export function compileToJson(src: string): string {
  return compile(src).json;
}

export { parse } from "./parser.js";
export { typecheck } from "./types.js";
export { generate } from "./codegen.js";
export { tokenize } from "./lexer.js";
