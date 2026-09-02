import "server-only";

import { z } from "zod";

const viaCepResponseSchema = z.object({
  bairro: z.string().trim().max(120).optional(),
  erro: z.literal(true).optional(),
  localidade: z.string().trim().max(120).optional(),
  logradouro: z.string().trim().max(160).optional(),
});

const VIA_CEP_URL = "https://viacep.com.br/ws";

export type ViaCepAddress = {
  bairro: string | null;
  cidade: string | null;
  logradouro: string | null;
};

export class ViaCepUnavailableError extends Error {
  constructor() {
    super("ViaCEP indisponível.");
  }
}

export class ViaCepGateway {
  async findAddress(cep: string): Promise<ViaCepAddress | null> {
    try {
      const response = await fetch(`${VIA_CEP_URL}/${cep}/json/`, {
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      });

      if (!response.ok) {
        throw new ViaCepUnavailableError();
      }

      const result = viaCepResponseSchema.safeParse(await response.json());
      if (!result.success) {
        throw new ViaCepUnavailableError();
      }

      if (result.data.erro) {
        return null;
      }

      return {
        logradouro: result.data.logradouro || null,
        bairro: result.data.bairro || null,
        cidade: result.data.localidade || null,
      };
    } catch (error) {
      if (error instanceof ViaCepUnavailableError) {
        throw error;
      }

      throw new ViaCepUnavailableError();
    }
  }
}
