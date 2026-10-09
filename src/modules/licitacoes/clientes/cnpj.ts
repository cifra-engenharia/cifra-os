export function normalizeCnpj(value: string): string {
  return value.trim().toUpperCase().replace(/[./-]/g, "");
}

export function isValidCnpj(value: string): boolean {
  const input = value.trim().toUpperCase();
  if (
    !/^(?:[A-Z0-9]{12}[0-9]{2}|[A-Z0-9]{2}\.[A-Z0-9]{3}\.[A-Z0-9]{3}\/[A-Z0-9]{4}-[0-9]{2})$/.test(
      input,
    )
  )
    return false;
  const cnpj = normalizeCnpj(input);
  if (/^(\d)\1{13}$/.test(cnpj)) return false;
  const digit = (base: string) => {
    let sum = 0;
    for (
      let i = base.length - 1, weight = 2;
      i >= 0;
      i--, weight = weight === 9 ? 2 : weight + 1
    ) {
      sum += (base.charCodeAt(i) - 48) * weight;
    }
    const remainder = sum % 11;
    return remainder < 2 ? "0" : String(11 - remainder);
  };
  const base = cnpj.slice(0, 12);
  const first = digit(base);
  return cnpj === base + first + digit(base + first);
}

export function formatCnpj(value: string): string {
  const raw = value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 14);
  return raw
    .replace(/^(.{2})(.)/, "$1.$2")
    .replace(/^(.{6})(.)/, "$1.$2")
    .replace(/^(.{10})(.)/, "$1/$2")
    .replace(/^(.{15})(.)/, "$1-$2");
}
