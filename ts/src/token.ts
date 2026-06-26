/**
 * Token definitions for the MiniC language.
 *
 * The lexer turns raw source text into a flat stream of these tokens, which the
 * parser then consumes to build an AST.
 */

export enum TokenType {
  // Literals
  Int = "Int",
  String = "String",
  True = "True",
  False = "False",
  Identifier = "Identifier",

  // Keywords
  Let = "Let",
  If = "If",
  Else = "Else",
  While = "While",
  Fn = "Fn",
  Return = "Return",
  Print = "Print",

  // Punctuation
  LParen = "LParen",
  RParen = "RParen",
  LBrace = "LBrace",
  RBrace = "RBrace",
  Comma = "Comma",
  Semicolon = "Semicolon",
  Colon = "Colon",
  Arrow = "Arrow", // ->

  // Operators
  Assign = "Assign", // =
  Plus = "Plus",
  Minus = "Minus",
  Star = "Star",
  Slash = "Slash",
  Percent = "Percent",
  Eq = "Eq", // ==
  Neq = "Neq", // !=
  Lt = "Lt",
  Lte = "Lte",
  Gt = "Gt",
  Gte = "Gte",
  And = "And", // &&
  Or = "Or", // ||
  Not = "Not", // !

  Eof = "Eof",
}

export interface Position {
  line: number;
  column: number;
}

export interface Token {
  type: TokenType;
  /** The literal source text of the token (for identifiers/strings/ints). */
  value: string;
  pos: Position;
}

/** Reserved words mapped to their token types. */
export const KEYWORDS: Record<string, TokenType> = {
  let: TokenType.Let,
  if: TokenType.If,
  else: TokenType.Else,
  while: TokenType.While,
  fn: TokenType.Fn,
  return: TokenType.Return,
  print: TokenType.Print,
  true: TokenType.True,
  false: TokenType.False,
};

export function tokenToString(tok: Token): string {
  if (
    tok.type === TokenType.Identifier ||
    tok.type === TokenType.Int ||
    tok.type === TokenType.String
  ) {
    return `${tok.type}(${tok.value})`;
  }
  return tok.type;
}
