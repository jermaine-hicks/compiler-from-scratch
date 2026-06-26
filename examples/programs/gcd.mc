// Greatest common divisor via the Euclidean algorithm, plus a Fibonacci loop.
fn gcd(a: int, b: int) -> int {
  while (b != 0) {
    let t = b;
    b = a % b;
    a = t;
  }
  return a;
}

print(gcd(48, 36));
print(gcd(17, 5));
print(gcd(100, 80));

// Iterative Fibonacci.
let a = 0;
let b = 1;
let n = 0;
while (n < 10) {
  let next = a + b;
  a = b;
  b = next;
  n = n + 1;
}
print(a);
