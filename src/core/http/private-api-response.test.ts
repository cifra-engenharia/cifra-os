import { describe, expect, it } from "vitest";
import { z } from "zod";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

import { privateApiError, privateApiJson } from "./private-api-response";

describe("privateApiResponse", () => {
  it("impede cache HTTP compartilhado de dados privados", async () => {
    const response = privateApiJson({ total: 1 });

    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual({ total: 1 });
  });

  it("traduz falhas de autorização sem expor detalhes internos", async () => {
    const response = privateApiError(new AuthorizationError("ACCESS_DENIED"));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      mensagem: "Acesso não autorizado.",
    });
  });

  it("identifica conflitos do contexto de acesso para atualizar a tela", () => {
    const response = privateApiError(
      new AuthorizationError("ACCESS_CONTEXT_CHANGED"),
    );
    expect(response.status).toBe(409);
    expect(response.headers.get("x-cifra-contexto-desatualizado")).toBe("1");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("sanitiza validação e falhas inesperadas", async () => {
    const validation = privateApiError(
      new z.ZodError([
        {
          code: "custom",
          path: ["pagina"],
          message: "constraint secreta",
        },
      ]),
    );
    const unexpected = privateApiError(new Error("senha do banco"));

    expect(validation.status).toBe(400);
    await expect(validation.json()).resolves.toEqual({
      mensagem: "Revise os filtros informados.",
    });
    expect(unexpected.status).toBe(500);
    await expect(unexpected.json()).resolves.toEqual({
      mensagem: "Não foi possível carregar os dados.",
    });
  });
});
