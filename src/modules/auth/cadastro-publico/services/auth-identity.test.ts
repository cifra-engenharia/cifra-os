import { expect, it } from "vitest";
import { extractAuthenticatedCadastroIdentity } from "./auth-identity";

it("reconhece desvinculação administrativa sem simular autocadastro", () => {
  const identity = {
    sub: crypto.randomUUID(),
    email: "teste@cifraengenharia.com.br",
  };
  expect(() =>
    extractAuthenticatedCadastroIdentity({ ...identity, app_metadata: {} }),
  ).toThrow();
  expect(
    extractAuthenticatedCadastroIdentity({
      ...identity,
      app_metadata: { vinculo_administrado: true },
    }),
  ).toMatchObject({
    funcionarioId: null,
    vinculoAdministrado: true,
  });
});
