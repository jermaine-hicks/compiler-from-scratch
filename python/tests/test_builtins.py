"""Tests for the native builtin implementations."""

from __future__ import annotations

import pytest

from vm.builtins import BUILTINS


def call(name, *args):
    arity, fn = BUILTINS[name]
    assert arity == len(args)
    return fn(*args)


def test_str_of_int():
    assert call("str", 42) == "42"
    assert call("str", -7) == "-7"


def test_str_bool():
    assert call("str_bool", True) == "true"
    assert call("str_bool", False) == "false"


def test_len():
    assert call("len", "hello") == 5
    assert call("len", "") == 0


def test_concat():
    assert call("concat", "ab", "cd") == "abcd"


def test_abs():
    assert call("abs", -9) == 9
    assert call("abs", 9) == 9


def test_min_max():
    assert call("min", 3, 7) == 3
    assert call("max", 3, 7) == 7
    assert call("min", -1, -5) == -5


@pytest.mark.parametrize("name", list(BUILTINS))
def test_all_builtins_have_callable_impls(name):
    arity, fn = BUILTINS[name]
    assert isinstance(arity, int)
    assert callable(fn)
