import { describe, expect, it } from "vitest";
import { tokenize } from "../src/lexer.js";
import { TokenType } from "../src/token.js";
import { LexError } from "../src/errors.js";

function types(src: string): TokenType[] {
  return tokenize(src).map((t) => t.type);
}

describe("lexer", () => {
  it("tokenizes integers and identifiers", () => {
    const toks = tokenize("let x = 42;");
    expect(toks.map((t) => t.type)).toEqual([
      TokenType.Let,
      TokenType.Identifier,
      TokenType.Assign,
      TokenType.Int,
      TokenType.Semicolon,
      TokenType.Eof,
    ]);
    expect(toks[1]!.value).toBe("x");
    expect(toks[3]!.value).toBe("42");
  });

  it("recognizes all keywords", () => {
    expect(types("if else while fn return print true false let")).toEqual([
      TokenType.If,
      TokenType.Else,
      TokenType.While,
      TokenType.Fn,
      TokenType.Return,
      TokenType.Print,
      TokenType.True,
      TokenType.False,
      TokenType.Let,
      TokenType.Eof,
    ]);
  });

  it("lexes two-character operators", () => {
    expect(types("== != <= >= && || ->")).toEqual([
      TokenType.Eq,
      TokenType.Neq,
      TokenType.Lte,
      TokenType.Gte,
      TokenType.And,
      TokenType.Or,
      TokenType.Arrow,
      TokenType.Eof,
    ]);
  });

  it("lexes single-character operators distinct from two-char", () => {
    expect(types("< > = ! + - * / %")).toEqual([
      TokenType.Lt,
      TokenType.Gt,
      TokenType.Assign,
      TokenType.Not,
      TokenType.Plus,
      TokenType.Minus,
      TokenType.Star,
      TokenType.Slash,
      TokenType.Percent,
      TokenType.Eof,
    ]);
  });

  it("handles string literals with escapes", () => {
    const toks = tokenize('"hello\\nworld\\t!"');
    expect(toks[0]!.type).toBe(TokenType.String);
    expect(toks[0]!.value).toBe("hello\nworld\t!");
  });

  it("skips line and block comments", () => {
    const src = `
      // a line comment
      let a = 1; /* inline */ let b = 2;
      /* multi
         line */
    `;
    const toks = tokenize(src).filter((t) => t.type !== TokenType.Eof);
    expect(toks.map((t) => t.type)).toEqual([
      TokenType.Let,
      TokenType.Identifier,
      TokenType.Assign,
      TokenType.Int,
      TokenType.Semicolon,
      TokenType.Let,
      TokenType.Identifier,
      TokenType.Assign,
      TokenType.Int,
      TokenType.Semicolon,
    ]);
  });

  it("tracks line/column positions", () => {
    const toks = tokenize("let\n  x");
    expect(toks[0]!.pos).toEqual({ line: 1, column: 1 });
    expect(toks[1]!.pos).toEqual({ line: 2, column: 3 });
  });

  it("rejects unterminated strings", () => {
    expect(() => tokenize('"oops')).toThrow(LexError);
  });

  it("rejects unterminated block comments", () => {
    expect(() => tokenize("/* never ends")).toThrow(LexError);
  });

  it("rejects invalid number literals", () => {
    expect(() => tokenize("123abc")).toThrow(LexError);
  });

  it("rejects unknown characters", () => {
    expect(() => tokenize("@")).toThrow(LexError);
  });

  it("rejects invalid escape sequences", () => {
    expect(() => tokenize('"\\q"')).toThrow(LexError);
  });
});
