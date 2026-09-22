import { describe, expect, it, vi } from "vitest";

import { SEGURANCA_CONFIGURACAO_CHAVES } from "./configuracoes.catalog";
import {
  PoliticaSenhaError,
  SegurancaPolicyService,
} from "./seguranca-policy.service";

function service(values: Record<string, boolean | number | string>) {
  return new SegurancaPolicyService({
    get: vi.fn(async (chave: string) => ({ valorAtual: values[chave] })),
  });
}

describe("SegurancaPolicyService", () => {
  it("entrega defaults aprovados para sessões e senha temporária", async () => {
    const policy = service({
      [SEGURANCA_CONFIGURACAO_CHAVES.sessaoTimeoutInatividadeMinutos]: 240,
      [SEGURANCA_CONFIGURACAO_CHAVES.sessaoDuracaoMaximaHoras]: 8,
      [SEGURANCA_CONFIGURACAO_CHAVES.senhaTemporariaValidadeMinutos]: 30,
      [SEGURANCA_CONFIGURACAO_CHAVES.senhaTemporariaTentativasMaximas]: 3,
    });

    await expect(policy.getSessionPolicy()).resolves.toEqual({
      timeoutInatividadeMinutos: 240,
      duracaoMaximaHoras: 8,
    });
    await expect(policy.getTemporaryPasswordPolicy()).resolves.toEqual({
      validadeMinutos: 30,
      tentativasMaximas: 3,
    });
  });

  it("aceita oito caracteres quando a política usa somente comprimento", async () => {
    const policy = service({
      [SEGURANCA_CONFIGURACAO_CHAVES.senhaTamanhoMinimo]: 8,
      [SEGURANCA_CONFIGURACAO_CHAVES.senhaComplexidade]: "SOMENTE_COMPRIMENTO",
    });

    await expect(policy.validatePassword("frase ok")).resolves.toBeUndefined();
  });

  it("rejeita tamanho e composição fora da política", async () => {
    const policy = service({
      [SEGURANCA_CONFIGURACAO_CHAVES.senhaTamanhoMinimo]: 8,
      [SEGURANCA_CONFIGURACAO_CHAVES.senhaComplexidade]:
        "MAIUSCULAS_MINUSCULAS_NUMEROS_E_SIMBOLOS",
    });

    await expect(policy.validatePassword("Abc1234")).rejects.toBeInstanceOf(
      PoliticaSenhaError,
    );
    await expect(policy.validatePassword("Abc1234!")).resolves.toBeUndefined();
  });
});
