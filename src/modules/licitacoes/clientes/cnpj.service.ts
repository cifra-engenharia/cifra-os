import "server-only";

import { z } from "zod";
import { isValidCnpj, normalizeCnpj } from "./cnpj";

const messages = {
  INVALIDO: "Informe um CNPJ válido.",
  NAO_ENCONTRADO:
    "CNPJ não encontrado na consulta. Você pode preencher o nome e salvar.",
  INDISPONIVEL:
    "Consulta de CNPJ indisponível. Tente novamente ou preencha o nome para salvar.",
} as const;

export class CnpjLookupError extends Error {
  constructor(readonly code: keyof typeof messages) {
    super(messages[code]);
    this.name = "CnpjLookupError";
  }
}

const providerSchema = z.object({
  taxId: z.string().refine(isValidCnpj).transform(normalizeCnpj),
  company: z.object({ name: z.string().trim().min(1).max(200) }),
  status: z.object({ text: z.string().trim().min(1).max(100) }),
});

export async function consultCnpj(input: string) {
  if (!isValidCnpj(input)) throw new CnpjLookupError("INVALIDO");
  const cnpj = normalizeCnpj(input);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(`https://open.cnpja.com/office/${cnpj}`, {
      signal: controller.signal,
      cache: "no-store",
      redirect: "error",
      headers: { Accept: "application/json" },
    });
    if (response.status === 404) throw new CnpjLookupError("NAO_ENCONTRADO");
    if (!response.ok) throw new CnpjLookupError("INDISPONIVEL");
    const data = providerSchema.parse(await response.json());
    if (data.taxId !== cnpj) throw new CnpjLookupError("INDISPONIVEL");
    return {
      cnpj: data.taxId,
      razaoSocial: data.company.name,
      situacaoCadastral: data.status.text,
    };
  } catch (error) {
    if (error instanceof CnpjLookupError) throw error;
    throw new CnpjLookupError("INDISPONIVEL");
  } finally {
    clearTimeout(timer);
  }
}
