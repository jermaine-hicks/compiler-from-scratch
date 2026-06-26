/**
 * Builtin functions available to every MiniC program. These are recognised by
 * the typechecker and compiled to dedicated `CALL_BUILTIN` instructions that
 * the Python VM implements natively.
 */

import type { FnSignature } from "./types.js";

export const BUILTIN_SIGNATURES: Record<string, FnSignature> = {
  // string conversions
  str: { params: ["int"], returnType: "string" },
  str_bool: { params: ["bool"], returnType: "string" },
  // string ops
  len: { params: ["string"], returnType: "int" },
  concat: { params: ["string", "string"], returnType: "string" },
  // int ops
  abs: { params: ["int"], returnType: "int" },
  min: { params: ["int", "int"], returnType: "int" },
  max: { params: ["int", "int"], returnType: "int" },
};

/** Builtin names, used by codegen to emit CALL_BUILTIN vs CALL. */
export const BUILTIN_NAMES: ReadonlySet<string> = new Set(
  Object.keys(BUILTIN_SIGNATURES),
);
