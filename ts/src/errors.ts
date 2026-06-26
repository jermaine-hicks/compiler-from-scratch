/**
 * Compiler error types. Each phase throws a specific subclass so callers (and
 * tests) can distinguish a lex error from a parse error from a type error.
 */

import type { Position } from "./token.js";

export class CompileError extends Error {
  readonly pos?: Position;
  constructor(message: string, pos?: Position) {
    const where = pos ? ` at ${pos.line}:${pos.column}` : "";
    super(`${message}${where}`);
    this.name = "CompileError";
    this.pos = pos;
  }
}

export class LexError extends CompileError {
  constructor(message: string, pos?: Position) {
    super(message, pos);
    this.name = "LexError";
  }
}

export class ParseError extends CompileError {
  constructor(message: string, pos?: Position) {
    super(message, pos);
    this.name = "ParseError";
  }
}

export class TypeError_ extends CompileError {
  constructor(message: string, pos?: Position) {
    super(message, pos);
    this.name = "TypeError";
  }
}

export class CodegenError extends CompileError {
  constructor(message: string, pos?: Position) {
    super(message, pos);
    this.name = "CodegenError";
  }
}
