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
});
