import { afterEach, describe, expect, it, vi } from "vitest";

import { QueryRequestError, requestJson } from "./query-request";

afterEach(() => vi.unstubAllGlobals());

describe("requestJson", () => {
  it("retorna a resposta JSON tipada", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ total: 2 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(requestJson<{ total: number }>("/api/teste")).resolves.toEqual(
      { total: 2 },
    );
  });

  it("expõe somente a mensagem pública recebida do servidor", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ mensagem: "Acesso não autorizado." }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(requestJson("/api/teste")).rejects.toEqual(
      expect.objectContaining<QueryRequestError>({
        name: "QueryRequestError",
        message: "Acesso não autorizado.",
        status: 403,
      }),
    );
  });

  it("mostra o identificador de uma falha administrativa sem depender de detalhes internos", async () => {
    const correlationId = "cad086b0-86be-48a7-8987-60221da85c7e";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ mensagem: "Acesso não autorizado.", correlationId }), {
          status: 403,
        }),
      ),
    );
    await expect(requestJson("/api/administracao/usuarios")).rejects.toMatchObject({
      message: `Acesso não autorizado. Código de rastreamento: ${correlationId}.`,
      status: 403,
    });
  });
});
