/**
 * The lexer (tokenizer) for MiniC.
 *
 * Converts source text into a flat array of {@link Token}. Whitespace and
 * comments (`// ...` to end of line, and `/* ... *\/` block comments) are
 * skipped. Tracks line/column positions for diagnostics.
 */

import { LexError } from "./errors.js";
import {
  KEYWORDS,
  type Position,
  type Token,
  TokenType,
} from "./token.js";

const isDigit = (c: string): boolean => c >= "0" && c <= "9";
const isAlpha = (c: string): boolean =>
  (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";
const isAlphaNum = (c: string): boolean => isAlpha(c) || isDigit(c);

export class Lexer {
  private readonly src: string;
  private pos = 0;
  private line = 1;
  private column = 1;

  constructor(src: string) {
    this.src = src;
  }

  /** Tokenize the entire input, including a trailing Eof token. */
  tokenize(): Token[] {
    const tokens: Token[] = [];
    let tok = this.next();
    while (tok.type !== TokenType.Eof) {
      tokens.push(tok);
      tok = this.next();
    }
    tokens.push(tok); // Eof
    return tokens;
  }

  private peek(offset = 0): string {
    return this.src[this.pos + offset] ?? "\0";
  }

  private advance(): string {
    const c = this.src[this.pos++] ?? "\0";
    if (c === "\n") {
      this.line++;
      this.column = 1;
    } else {
      this.column++;
    }
    return c;
  }

  private here(): Position {
    return { line: this.line, column: this.column };
  }

  private skipTrivia(): void {
    for (;;) {
      const c = this.peek();
      if (c === " " || c === "\t" || c === "\r" || c === "\n") {
        this.advance();
        continue;
      }
      // Line comment
      if (c === "/" && this.peek(1) === "/") {
        while (this.peek() !== "\n" && this.peek() !== "\0") this.advance();
        continue;
      }
      // Block comment
      if (c === "/" && this.peek(1) === "*") {
        const start = this.here();
        this.advance();
        this.advance();
        for (;;) {
          if (this.peek() === "\0") {
            throw new LexError("unterminated block comment", start);
          }
          if (this.peek() === "*" && this.peek(1) === "/") {
            this.advance();
            this.advance();
            break;
          }
          this.advance();
        }
        continue;
      }
      break;
    }
  }

  private next(): Token {
    this.skipTrivia();
    const start = this.here();
    const c = this.peek();

    if (c === "\0") {
      return { type: TokenType.Eof, value: "", pos: start };
    }

    if (isDigit(c)) return this.lexNumber(start);
    if (isAlpha(c)) return this.lexIdentifier(start);
    if (c === '"') return this.lexString(start);

    return this.lexOperator(start);
  }

  private lexNumber(start: Position): Token {
    let text = "";
    while (isDigit(this.peek())) text += this.advance();
    // Reject things like `12abc` — identifiers may not start with a digit.
    if (isAlpha(this.peek())) {
      throw new LexError(
        `invalid number literal: unexpected '${this.peek()}'`,
        start,
      );
    }
    return { type: TokenType.Int, value: text, pos: start };
  }

  private lexIdentifier(start: Position): Token {
    let text = "";
    while (isAlphaNum(this.peek())) text += this.advance();
    const kw = KEYWORDS[text];
    if (kw !== undefined) {
      return { type: kw, value: text, pos: start };
    }
    return { type: TokenType.Identifier, value: text, pos: start };
  }

  private lexString(start: Position): Token {
    this.advance(); // opening quote
    let text = "";
    for (;;) {
      const c = this.peek();
      if (c === "\0" || c === "\n") {
        throw new LexError("unterminated string literal", start);
      }
      if (c === '"') {
        this.advance();
        break;
      }
      if (c === "\\") {
        this.advance();
        const esc = this.advance();
        switch (esc) {
          case "n":
            text += "\n";
            break;
          case "t":
            text += "\t";
            break;
          case "r":
            text += "\r";
            break;
          case '"':
            text += '"';
            break;
          case "\\":
            text += "\\";
            break;
          case "0":
            text += "\0";
            break;
          default:
            throw new LexError(`invalid escape sequence '\\${esc}'`, start);
        }
        continue;
      }
      text += this.advance();
    }
    return { type: TokenType.String, value: text, pos: start };
  }

  private lexOperator(start: Position): Token {
    const c = this.advance();
    const two = c + this.peek();

    // Two-character operators
    switch (two) {
      case "->":
        this.advance();
        return { type: TokenType.Arrow, value: "->", pos: start };
      case "==":
        this.advance();
        return { type: TokenType.Eq, value: "==", pos: start };
      case "!=":
        this.advance();
        return { type: TokenType.Neq, value: "!=", pos: start };
      case "<=":
        this.advance();
        return { type: TokenType.Lte, value: "<=", pos: start };
      case ">=":
        this.advance();
        return { type: TokenType.Gte, value: ">=", pos: start };
      case "&&":
        this.advance();
        return { type: TokenType.And, value: "&&", pos: start };
      case "||":
        this.advance();
        return { type: TokenType.Or, value: "||", pos: start };
    }

    switch (c) {
      case "(":
        return { type: TokenType.LParen, value: c, pos: start };
      case ")":
        return { type: TokenType.RParen, value: c, pos: start };
      case "{":
        return { type: TokenType.LBrace, value: c, pos: start };
      case "}":
        return { type: TokenType.RBrace, value: c, pos: start };
      case ",":
        return { type: TokenType.Comma, value: c, pos: start };
      case ";":
        return { type: TokenType.Semicolon, value: c, pos: start };
      case ":":
        return { type: TokenType.Colon, value: c, pos: start };
      case "=":
        return { type: TokenType.Assign, value: c, pos: start };
      case "+":
        return { type: TokenType.Plus, value: c, pos: start };
      case "-":
        return { type: TokenType.Minus, value: c, pos: start };
      case "*":
        return { type: TokenType.Star, value: c, pos: start };
      case "/":
        return { type: TokenType.Slash, value: c, pos: start };
      case "%":
        return { type: TokenType.Percent, value: c, pos: start };
      case "<":
        return { type: TokenType.Lt, value: c, pos: start };
      case ">":
        return { type: TokenType.Gt, value: c, pos: start };
      case "!":
        return { type: TokenType.Not, value: c, pos: start };
    }

    throw new LexError(`unexpected character '${c}'`, start);
  }
}

export function tokenize(src: string): Token[] {
  return new Lexer(src).tokenize();
}
