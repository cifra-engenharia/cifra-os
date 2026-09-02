import { afterEach, describe, expect, it, vi } from "vitest";

import { ViaCepGateway, ViaCepUnavailableError } from "./viacep.gateway";

afterEach(() => vi.restoreAllMocks());

describe("ViaCepGateway", () => {
  it("sanitiza e mapeia somente os campos de endereço permitidos", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          bairro: "  Boa Viagem  ",
          localidade: "Recife",
          logradouro: "Av. Conselheiro Aguiar",
          uf: "PE",
        }),
      ),
    );

    await expect(new ViaCepGateway().findAddress("51020000")).resolves.toEqual({
      logradouro: "Av. Conselheiro Aguiar",
      bairro: "Boa Viagem",
      cidade: "Recife",
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://viacep.com.br/ws/51020000/json/",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("retorna nulo para CEP inexistente e não expõe payload inválido", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ erro: true })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ localidade: 123 })));

    const gateway = new ViaCepGateway();
    await expect(gateway.findAddress("00000000")).resolves.toBeNull();
    await expect(gateway.findAddress("50000000")).rejects.toBeInstanceOf(
      ViaCepUnavailableError,
    );
  });
});
