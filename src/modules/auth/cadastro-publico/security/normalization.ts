import { isIP } from "node:net";

import { CadastroPublicoError } from "../domain/errors";

const CORPORATE_EMAIL_PATTERN = /^[^@\s]+@cifraengenharia[.]com[.]br$/;

export function normalizeCpf(value: string): string {
  const normalized = value.replace(/\D/g, "");

  if (!/^\d{11}$/.test(normalized)) {
    throw new CadastroPublicoError("ENTRADA_INVALIDA");
  }

  return normalized;
}

function normalizeMappedIpv4(canonicalIpv6: string): string | null {
  const match = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(canonicalIpv6);

  if (!match) {
    return null;
  }

  const high = Number.parseInt(match[1], 16);
  const low = Number.parseInt(match[2], 16);

  return [(high >> 8) & 0xff, high & 0xff, (low >> 8) & 0xff, low & 0xff].join(
    ".",
  );
}

export function normalizeIp(value: string): string {
  const trimmed = value.trim();
  const version = isIP(trimmed);

  if (version === 0) {
    throw new CadastroPublicoError("ENTRADA_INVALIDA");
  }

  if (version === 4) {
    return trimmed;
  }

  const hostname = new URL(`http://[${trimmed}]/`).hostname;
  const canonicalIpv6 = hostname.slice(1, -1).toLowerCase();

  return normalizeMappedIpv4(canonicalIpv6) ?? canonicalIpv6;
}

export function normalizeCorporateEmail(value: string): string {
  const normalized = value.trim().toLowerCase();

  if (!CORPORATE_EMAIL_PATTERN.test(normalized)) {
    throw new CadastroPublicoError("ENTRADA_INVALIDA");
  }

  return normalized;
}

export function maskEmployeeName(value: string): string {
  const parts = value.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    throw new CadastroPublicoError("ENTRADA_INVALIDA");
  }

  if (parts.length === 1) {
    return parts[0];
  }

  return `${parts[0]} ${parts
    .slice(1)
    .map((part) => `${part[0].toUpperCase()}.`)
    .join(" ")}`;
}
