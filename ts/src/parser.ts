/**
 * Recursive-descent parser with Pratt-style operator precedence.
 *
 * Grammar (informal):
 *
 *   program    := item*
 *   item       := fnDecl | stmt
 *   fnDecl     := 'fn' IDENT '(' params? ')' ('->' type)? block
 *   params     := param (',' param)*
 *   param      := IDENT ':' type
 *   type       := 'int' | 'bool' | 'string' | 'void'   (as identifiers)
 *   block      := '{' stmt* '}'
 *   stmt       := letStmt | ifStmt | whileStmt | returnStmt | printStmt
 *               | block | exprStmt
 *   letStmt    := 'let' IDENT (':' type)? '=' expr ';'
 *   ifStmt     := 'if' '(' expr ')' block ('else' (block | ifStmt))?
 *   whileStmt  := 'while' '(' expr ')' block
 *   returnStmt := 'return' expr? ';'
 *   printStmt  := 'print' '(' expr ')' ';'
 *   exprStmt   := expr ';'
 *   expr       := assignment
 *   assignment := IDENT '=' assignment | logicOr
 *   ... binary precedence levels ...
 *   unary      := ('-' | '!') unary | call
 *   call       := IDENT '(' args? ')' | primary
 *   primary    := INT | STRING | 'true' | 'false' | IDENT | '(' expr ')'
 */

import type {
  Block,
  Expr,
  FnDecl,
  Param,
  Program,
  Stmt,
  TypeName,
} from "./ast.js";
import { ParseError } from "./errors.js";
import { type Position, type Token, TokenType, tokenToString } from "./token.js";
import { tokenize } from "./lexer.js";

const TYPE_NAMES: ReadonlySet<string> = new Set([
  "int",
  "bool",
  "string",
  "void",
]);

export class Parser {
  private readonly tokens: Token[];
  private idx = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  // --- token cursor helpers ------------------------------------------------

  private peek(offset = 0): Token {
    const i = this.idx + offset;
    return this.tokens[i] ?? this.tokens[this.tokens.length - 1]!;
  }

  private check(type: TokenType): boolean {
    return this.peek().type === type;
  }

  private advance(): Token {
    const t = this.tokens[this.idx]!;
    if (t.type !== TokenType.Eof) this.idx++;
    return t;
  }

  private match(...types: TokenType[]): Token | null {
    if (types.includes(this.peek().type)) return this.advance();
    return null;
  }

  private expect(type: TokenType, what?: string): Token {
    if (this.check(type)) return this.advance();
    const got = tokenToString(this.peek());
    throw new ParseError(
      `expected ${what ?? type} but got ${got}`,
      this.peek().pos,
    );
  }

  // --- program -------------------------------------------------------------

  parseProgram(): Program {
    const pos = this.peek().pos;
    const functions: FnDecl[] = [];
    const main: Stmt[] = [];

    while (!this.check(TokenType.Eof)) {
      if (this.check(TokenType.Fn)) {
        functions.push(this.parseFnDecl());
      } else {
        main.push(this.parseStmt());
      }
    }

    return { kind: "Program", functions, main, pos };
  }

  private parseFnDecl(): FnDecl {
    const pos = this.expect(TokenType.Fn).pos;
    const name = this.expect(TokenType.Identifier, "function name").value;
    this.expect(TokenType.LParen);

    const params: Param[] = [];
    if (!this.check(TokenType.RParen)) {
      do {
        const pTok = this.expect(TokenType.Identifier, "parameter name");
        this.expect(TokenType.Colon, "':' before parameter type");
        const type = this.parseType();
        params.push({ name: pTok.value, type, pos: pTok.pos });
      } while (this.match(TokenType.Comma));
    }
    this.expect(TokenType.RParen);

    let returnType: TypeName = "void";
    if (this.match(TokenType.Arrow)) {
      returnType = this.parseType();
    }

    const body = this.parseBlock();
    return { kind: "FnDecl", name, params, returnType, body, pos };
  }

  private parseType(): TypeName {
    const tok = this.expect(TokenType.Identifier, "type name");
    if (!TYPE_NAMES.has(tok.value)) {
      throw new ParseError(`unknown type '${tok.value}'`, tok.pos);
    }
    return tok.value as TypeName;
  }

  // --- statements ----------------------------------------------------------

  private parseBlock(): Block {
    const pos = this.expect(TokenType.LBrace).pos;
    const stmts: Stmt[] = [];
    while (!this.check(TokenType.RBrace) && !this.check(TokenType.Eof)) {
      stmts.push(this.parseStmt());
    }
    this.expect(TokenType.RBrace, "'}'");
    return { kind: "Block", stmts, pos };
  }

  private parseStmt(): Stmt {
    switch (this.peek().type) {
      case TokenType.Let:
        return this.parseLet();
      case TokenType.If:
        return this.parseIf();
      case TokenType.While:
        return this.parseWhile();
      case TokenType.Return:
        return this.parseReturn();
      case TokenType.Print:
        return this.parsePrint();
      case TokenType.LBrace:
        return this.parseBlock();
      default:
        return this.parseExprStmt();
    }
  }

  private parseLet(): Stmt {
    const pos = this.expect(TokenType.Let).pos;
    const name = this.expect(TokenType.Identifier, "variable name").value;
    let declaredType: TypeName | undefined;
    if (this.match(TokenType.Colon)) {
      declaredType = this.parseType();
    }
    this.expect(TokenType.Assign, "'=' in let binding");
    const init = this.parseExpr();
    this.expect(TokenType.Semicolon, "';' after let binding");
    return { kind: "LetStmt", name, declaredType, init, pos };
  }

  private parseIf(): Stmt {
    const pos = this.expect(TokenType.If).pos;
    this.expect(TokenType.LParen, "'(' after if");
    const cond = this.parseExpr();
    this.expect(TokenType.RParen, "')' after if condition");
    const then = this.parseBlock();
    let else_: Block | undefined;
    if (this.match(TokenType.Else)) {
      if (this.check(TokenType.If)) {
        // `else if` — wrap the nested if in a synthetic block.
        const nested = this.parseIf();
        else_ = { kind: "Block", stmts: [nested], pos: nested.pos };
      } else {
        else_ = this.parseBlock();
      }
    }
    return { kind: "IfStmt", cond, then, else_, pos };
  }

  private parseWhile(): Stmt {
    const pos = this.expect(TokenType.While).pos;
    this.expect(TokenType.LParen, "'(' after while");
    const cond = this.parseExpr();
    this.expect(TokenType.RParen, "')' after while condition");
    const body = this.parseBlock();
    return { kind: "WhileStmt", cond, body, pos };
  }

  private parseReturn(): Stmt {
    const pos = this.expect(TokenType.Return).pos;
    let value: Expr | undefined;
    if (!this.check(TokenType.Semicolon)) {
      value = this.parseExpr();
    }
    this.expect(TokenType.Semicolon, "';' after return");
    return { kind: "ReturnStmt", value, pos };
  }

  private parsePrint(): Stmt {
    const pos = this.expect(TokenType.Print).pos;
    this.expect(TokenType.LParen, "'(' after print");
    const value = this.parseExpr();
    this.expect(TokenType.RParen, "')' after print argument");
    this.expect(TokenType.Semicolon, "';' after print");
    return { kind: "PrintStmt", value, pos };
  }

  private parseExprStmt(): Stmt {
    const pos = this.peek().pos;
    const expr = this.parseExpr();
    this.expect(TokenType.Semicolon, "';' after expression");
    return { kind: "ExprStmt", expr, pos };
  }

  // --- expressions (precedence climbing) -----------------------------------

  private parseExpr(): Expr {
    return this.parseAssignment();
  }

  private parseAssignment(): Expr {
    // Look for `IDENT = ...` (right-associative).
    if (
      this.check(TokenType.Identifier) &&
      this.peek(1).type === TokenType.Assign
    ) {
      const nameTok = this.advance();
      this.advance(); // '='
      const value = this.parseAssignment();
      return {
        kind: "Assign",
        name: nameTok.value,
        value,
        pos: nameTok.pos,
      };
    }
    return this.parseOr();
  }

  private parseOr(): Expr {
    let left = this.parseAnd();
    while (this.check(TokenType.Or)) {
      const pos = this.advance().pos;
      const right = this.parseAnd();
      left = { kind: "Binary", op: "||", left, right, pos };
    }
    return left;
  }

  private parseAnd(): Expr {
    let left = this.parseEquality();
    while (this.check(TokenType.And)) {
      const pos = this.advance().pos;
      const right = this.parseEquality();
      left = { kind: "Binary", op: "&&", left, right, pos };
    }
    return left;
  }

  private parseEquality(): Expr {
    let left = this.parseComparison();
    for (;;) {
      const tok = this.match(TokenType.Eq, TokenType.Neq);
      if (!tok) break;
      const op = tok.type === TokenType.Eq ? "==" : "!=";
      const right = this.parseComparison();
      left = { kind: "Binary", op, left, right, pos: tok.pos };
    }
    return left;
  }

  private parseComparison(): Expr {
    let left = this.parseAdditive();
    for (;;) {
      const tok = this.match(
        TokenType.Lt,
        TokenType.Lte,
        TokenType.Gt,
        TokenType.Gte,
      );
      if (!tok) break;
      const op =
        tok.type === TokenType.Lt
          ? "<"
          : tok.type === TokenType.Lte
            ? "<="
            : tok.type === TokenType.Gt
              ? ">"
              : ">=";
      const right = this.parseAdditive();
      left = { kind: "Binary", op, left, right, pos: tok.pos };
    }
    return left;
  }

  private parseAdditive(): Expr {
    let left = this.parseMultiplicative();
    for (;;) {
      const tok = this.match(TokenType.Plus, TokenType.Minus);
      if (!tok) break;
      const op = tok.type === TokenType.Plus ? "+" : "-";
      const right = this.parseMultiplicative();
      left = { kind: "Binary", op, left, right, pos: tok.pos };
    }
    return left;
  }

  private parseMultiplicative(): Expr {
    let left = this.parseUnary();
    for (;;) {
      const tok = this.match(TokenType.Star, TokenType.Slash, TokenType.Percent);
      if (!tok) break;
      const op =
        tok.type === TokenType.Star
          ? "*"
          : tok.type === TokenType.Slash
            ? "/"
            : "%";
      const right = this.parseUnary();
      left = { kind: "Binary", op, left, right, pos: tok.pos };
    }
    return left;
  }

  private parseUnary(): Expr {
    const tok = this.match(TokenType.Minus, TokenType.Not);
    if (tok) {
      const operand = this.parseUnary();
      const op = tok.type === TokenType.Minus ? "-" : "!";
      return { kind: "Unary", op, operand, pos: tok.pos };
    }
    return this.parseCall();
  }

  private parseCall(): Expr {
    // A call is only `IDENT ( args )`; otherwise fall through to primary.
    if (
      this.check(TokenType.Identifier) &&
      this.peek(1).type === TokenType.LParen
    ) {
      const nameTok = this.advance();
      this.advance(); // '('
      const args: Expr[] = [];
      if (!this.check(TokenType.RParen)) {
        do {
          args.push(this.parseExpr());
        } while (this.match(TokenType.Comma));
      }
      this.expect(TokenType.RParen, "')' after arguments");
      return { kind: "Call", callee: nameTok.value, args, pos: nameTok.pos };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): Expr {
    const tok = this.peek();
    switch (tok.type) {
      case TokenType.Int: {
        this.advance();
        const n = Number.parseInt(tok.value, 10);
        if (!Number.isSafeInteger(n)) {
          throw new ParseError(`integer literal out of range: ${tok.value}`, tok.pos);
        }
        return { kind: "IntLiteral", value: n, pos: tok.pos };
      }
      case TokenType.String:
        this.advance();
        return { kind: "StringLiteral", value: tok.value, pos: tok.pos };
      case TokenType.True:
        this.advance();
        return { kind: "BoolLiteral", value: true, pos: tok.pos };
      case TokenType.False:
        this.advance();
        return { kind: "BoolLiteral", value: false, pos: tok.pos };
      case TokenType.Identifier:
        this.advance();
        return { kind: "Identifier", name: tok.value, pos: tok.pos };
      case TokenType.LParen: {
        this.advance();
        const inner = this.parseExpr();
        this.expect(TokenType.RParen, "')'");
        return inner;
      }
      default:
        throw new ParseError(
          `unexpected token ${tokenToString(tok)} in expression`,
          tok.pos,
        );
    }
  }
}

export function parse(src: string): Program {
  const tokens = tokenize(src);
  return new Parser(tokens).parseProgram();
}

export function parseTokens(tokens: Token[]): Program {
  return new Parser(tokens).parseProgram();
}

export type { Position };
