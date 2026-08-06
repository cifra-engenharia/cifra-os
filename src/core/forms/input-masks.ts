export type InputMask = "cpf" | "cep" | "telefone" | "celular";

const maxDigitsByMask: Record<InputMask, number> = {
  cpf: 11,
  cep: 8,
  telefone: 10,
  celular: 11,
};

export function formatMaskedInput(mask: InputMask, value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, maxDigitsByMask[mask]);

  if (mask === "cpf") {
    return formatCpfInput(digits);
  }

  if (mask === "cep") {
    return formatCepInput(digits);
  }

  return formatPhoneInput(digits, mask === "celular" ? 5 : 4);
}

export function formatCpfInput(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  const first = digits.slice(0, 3);
  const second = digits.slice(3, 6);
  const third = digits.slice(6, 9);
  const verifier = digits.slice(9, 11);

  if (digits.length <= 3) return first;
  if (digits.length <= 6) return `${first}.${second}`;
  if (digits.length <= 9) return `${first}.${second}.${third}`;
  return `${first}.${second}.${third}-${verifier}`;
}

function formatCepInput(digits: string): string {
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

function formatPhoneInput(digits: string, prefixLength: 4 | 5): string {
  if (!digits) return "";
  if (digits.length < 3) return `(${digits}`;

  const areaCode = digits.slice(0, 2);
  const prefix = digits.slice(2, 2 + prefixLength);
  const suffix = digits.slice(2 + prefixLength);

  if (!suffix) return `(${areaCode}) ${prefix}`;
  return `(${areaCode}) ${prefix}-${suffix}`;
}
