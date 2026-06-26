// Compute factorials recursively.
fn fact(n: int) -> int {
  if (n <= 1) {
    return 1;
  }
  return n * fact(n - 1);
}

let i = 1;
while (i <= 6) {
  print(fact(i));
  i = i + 1;
}
