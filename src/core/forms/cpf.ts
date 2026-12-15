export function normalizeCpfDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function isValidCpf(value: string): boolean {
  const digits = normalizeCpfDigits(value);
  if (!/^\d{11}$/.test(digits)) {
    return false;
  }

  if (/^(\d)\1{10}$/.test(digits)) {
    return false;
  }

  const numbers = Array.from(digits, Number);

  let firstSum = 0;
  for (let index = 0; index < 9; index += 1) {
    firstSum += numbers[index] * (10 - index);
  }
  const firstRemainder = (firstSum * 10) % 11;
  const firstDigit = firstRemainder === 10 ? 0 : firstRemainder;
  if (numbers[9] !== firstDigit) {
    return false;
  }

  let secondSum = 0;
  for (let index = 0; index < 10; index += 1) {
    secondSum += numbers[index] * (11 - index);
  }
  const secondRemainder = (secondSum * 10) % 11;
  const secondDigit = secondRemainder === 10 ? 0 : secondRemainder;
  return numbers[10] === secondDigit;
}
