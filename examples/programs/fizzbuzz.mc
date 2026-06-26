// Classic FizzBuzz for 1..15, using string builtins.
fn fizzbuzz(n: int) -> string {
  if (n % 15 == 0) { return "FizzBuzz"; }
  if (n % 3 == 0) { return "Fizz"; }
  if (n % 5 == 0) { return "Buzz"; }
  return str(n);
}

let i = 1;
while (i <= 15) {
  print(fizzbuzz(i));
  i = i + 1;
}
