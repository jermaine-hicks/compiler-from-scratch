"""End-to-end tests: compile MiniC source with the TypeScript compiler, then
run the resulting bytecode on the Python VM and assert the program output.

These depend on the STUBBED codegen, so the entire module is SKIPPED on `main`
(where the compiler throws `NotImplemented`) and runs green on `solution`.

The skip is automatic: we probe the compiler once with a trivial program; if it
fails to produce bytecode, every test here is skipped with a clear reason.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys

import pytest

from vm import run_source

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(os.path.dirname(HERE))
TS_DIR = os.path.join(REPO_ROOT, "ts")
EXAMPLES_DIR = os.path.join(REPO_ROOT, "examples")


CLI_JS = os.path.join(TS_DIR, "dist", "src", "cli.js")

_built = False


def _node() -> str | None:
    return shutil.which("node")


def _npx() -> str | None:
    # On Windows npm ships npx.cmd; shutil.which finds the right one.
    return shutil.which("npx") or shutil.which("npx.cmd")


def _ensure_built() -> None:
    """Compile the TS project to dist/ once per test session.

    The CLI source imports siblings with `.js` specifiers (the TS+ESM
    convention), which Node's type-stripping does not resolve, so we run the
    real `tsc` build and execute the emitted JavaScript instead.
    """
    global _built
    if _built:
        return
    npx = _npx()
    assert npx is not None, "npx not found on PATH"
    proc = subprocess.run(
        [npx, "tsc", "-p", "tsconfig.json"],
        capture_output=True,
        text=True,
        cwd=TS_DIR,
    )
    if proc.returncode != 0:
        raise RuntimeError(
            f"tsc build failed ({proc.returncode}): "
            f"{proc.stdout.strip()}\n{proc.stderr.strip()}"
        )
    _built = True


def compile_file(path: str) -> str:
    node = _node()
    assert node is not None, "node not found on PATH"
    _ensure_built()
    proc = subprocess.run(
        [node, CLI_JS, path],
        capture_output=True,
        text=True,
        cwd=TS_DIR,
    )
    if proc.returncode != 0:
        raise RuntimeError(
            f"compiler exited {proc.returncode}: {proc.stderr.strip()}"
        )
    return proc.stdout


def compile_text(src: str, tmp_path) -> str:
    p = tmp_path / "prog.mc"
    p.write_text(src, encoding="utf-8")
    return compile_file(str(p))


def _codegen_works() -> bool:
    """Probe whether codegen is implemented (returns True on `solution`)."""
    if _node() is None:
        return False
    try:
        import tempfile

        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, "probe.mc")
            with open(f, "w", encoding="utf-8") as fh:
                fh.write("print(1);")
            out = compile_file(f)
            json.loads(out)
            return True
    except Exception:
        return False


pytestmark = pytest.mark.skipif(
    not _codegen_works(),
    reason="codegen is stubbed (expected on `main`); run on `solution` branch",
)


# --- (source, expected output) pairs --------------------------------------

CASES = [
    ("print(1 + 2 * 3);", "7\n"),
    ("print(10 - 3 - 2);", "5\n"),
    ("print((1 + 2) * 3);", "9\n"),
    ("print(7 / 2);", "3\n"),
    ("print(-7 / 2);", "-3\n"),
    ("print(7 % 3);", "1\n"),
    ("print(true && false);", "false\n"),
    ("print(true || false);", "true\n"),
    ("print(!false);", "true\n"),
    ("print(3 < 5);", "true\n"),
    ("print(5 == 5);", "true\n"),
    ('print("foo" + "bar");', "foobar\n"),
    ('print(len("hello"));', "5\n"),
    ("print(abs(-12));", "12\n"),
    ("print(max(3, 9));", "9\n"),
    ("print(min(3, 9));", "3\n"),
    ('print(concat("a", "b"));', "ab\n"),
    ("let x = 5; let y = x * 2; print(y);", "10\n"),
    ("let x = 1; x = x + 4; print(x);", "5\n"),
    (
        "if (3 > 2) { print(100); } else { print(200); }",
        "100\n",
    ),
    (
        "if (3 < 2) { print(100); } else { print(200); }",
        "200\n",
    ),
    (
        "let i = 0; let s = 0; while (i < 5) { s = s + i; i = i + 1; } print(s);",
        "10\n",
    ),
]


@pytest.mark.parametrize("src,expected", CASES)
def test_compile_and_run(src, expected, tmp_path):
    bytecode = compile_text(src, tmp_path)
    assert run_source(bytecode) == expected


def test_function_call_and_return(tmp_path):
    src = """
        fn add(a: int, b: int) -> int { return a + b; }
        fn square(n: int) -> int { return n * n; }
        print(add(2, 3));
        print(square(4));
        print(add(square(2), square(3)));
    """
    out = run_source(compile_text(src, tmp_path))
    assert out == "5\n16\n13\n"


def test_recursion_factorial(tmp_path):
    src = """
        fn fact(n: int) -> int {
            if (n <= 1) { return 1; }
            return n * fact(n - 1);
        }
        print(fact(5));
        print(fact(0));
    """
    out = run_source(compile_text(src, tmp_path))
    assert out == "120\n1\n"


def test_recursion_fib(tmp_path):
    src = """
        fn fib(n: int) -> int {
            if (n < 2) { return n; }
            return fib(n - 1) + fib(n - 2);
        }
        print(fib(10));
    """
    out = run_source(compile_text(src, tmp_path))
    assert out == "55\n"


def test_short_circuit_evaluation(tmp_path):
    # If && did not short-circuit, dividing in the guard would blow up; but
    # MiniC has no side effects in conditions, so we just check the boolean.
    src = """
        let a = 5;
        let b = 0;
        print(b != 0 && a / b > 1);
        print(b == 0 || a / 1 > 100);
    """
    out = run_source(compile_text(src, tmp_path))
    assert out == "false\ntrue\n"


def test_string_builtins_combo(tmp_path):
    src = """
        let name = "world";
        let greeting = concat("hello, ", name);
        print(greeting);
        print(len(greeting));
        print(str(len(greeting)) + " chars");
    """
    out = run_source(compile_text(src, tmp_path))
    assert out == "hello, world\n12\n12 chars\n"


def test_nested_loops(tmp_path):
    src = """
        let i = 1;
        let total = 0;
        while (i <= 3) {
            let j = 1;
            while (j <= 3) {
                total = total + i * j;
                j = j + 1;
            }
            i = i + 1;
        }
        print(total);
    """
    # (1+2+3)*(1+2+3) = 36
    out = run_source(compile_text(src, tmp_path))
    assert out == "36\n"


def test_example_programs_match_expected():
    """Compile every examples/programs/*.mc and compare to examples/expected/*.txt."""
    progs_dir = os.path.join(EXAMPLES_DIR, "programs")
    expected_dir = os.path.join(EXAMPLES_DIR, "expected")
    if not os.path.isdir(progs_dir):
        pytest.skip("no examples directory")
    names = sorted(f for f in os.listdir(progs_dir) if f.endswith(".mc"))
    assert names, "expected at least one example program"
    for name in names:
        prog = os.path.join(progs_dir, name)
        exp = os.path.join(expected_dir, name[:-3] + ".txt")
        with open(exp, "r", encoding="utf-8") as fh:
            expected = fh.read()
        bytecode = compile_file(prog)
        actual = run_source(bytecode)
        assert actual == expected, f"{name}: {actual!r} != {expected!r}"


if __name__ == "__main__":  # manual smoke run
    sys.exit(pytest.main([__file__, "-v"]))
