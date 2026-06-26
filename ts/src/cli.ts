#!/usr/bin/env node
/**
 * MiniC command-line compiler.
 *
 * Usage:
 *   node --experimental-strip-types src/cli.ts <input.mc> [-o out.json]
 *   node --experimental-strip-types src/cli.ts <input.mc>          # to stdout
 *
 * Reads a MiniC source file, compiles it to JSON bytecode, and writes the
 * result to the output file (or stdout). Exits non-zero on a compile error.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { compileToJson } from "./compiler.js";
import { CompileError } from "./errors.js";

function main(argv: string[]): number {
  const args = argv.slice(2);
  if (args.length === 0 || args[0] === "-h" || args[0] === "--help") {
    process.stderr.write(
      "usage: minic <input.mc> [-o output.json]\n",
    );
    return args.length === 0 ? 1 : 0;
  }

  let input: string | undefined;
  let output: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "-o" || a === "--out") {
      output = args[++i];
    } else if (!input) {
      input = a;
    }
  }

  if (!input) {
    process.stderr.write("error: no input file\n");
    return 1;
  }

  let src: string;
  try {
    src = readFileSync(input, "utf8");
  } catch {
    process.stderr.write(`error: cannot read '${input}'\n`);
    return 1;
  }

  let json: string;
  try {
    json = compileToJson(src);
  } catch (e) {
    if (e instanceof CompileError) {
      process.stderr.write(`${e.name}: ${e.message}\n`);
    } else {
      process.stderr.write(`error: ${(e as Error).message}\n`);
    }
    return 2;
  }

  if (output) {
    writeFileSync(output, json + "\n", "utf8");
  } else {
    process.stdout.write(json + "\n");
  }
  return 0;
}

process.exit(main(process.argv));
