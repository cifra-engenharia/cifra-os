import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({ authorize: vi.fn(), consult: vi.fn() }));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAnyPermission: mocks.authorize,
}));
vi.mock("@/modules/licitacoes/clientes/cnpj.service", async (original) => ({
  ...(await original<object>()),
  consultCnpj: mocks.consult,
}));
import { GET } from "./route";
import { CnpjLookupError } from "@/modules/licitacoes/clientes/cnpj.service";
beforeEach(() => vi.resetAllMocks());
const request = () =>
  new Request(
    "http://localhost/api/licitacoes/clientes/cnpj?cnpj=11222333000181",
  );
describe("consulta privada de CNPJ", () => {
  it.each(["AUTHENTICATION_REQUIRED", "ACCESS_DENIED"] as const)(
    "bloqueia %s antes do provedor",
    async (code) => {
      mocks.authorize.mockRejectedValue(new AuthorizationError(code));
      expect((await GET(request())).status).toBe(
        code === "AUTHENTICATION_REQUIRED" ? 401 : 403,
      );
      expect(mocks.consult).not.toHaveBeenCalled();
    },
  );
  it("exige criar OU editar e devolve resposta privada", async () => {
    mocks.consult.mockResolvedValue({
      cnpj: "11222333000181",
      razaoSocial: "Companhia",
      situacaoCadastral: "BAIXADA",
    });
    const response = await GET(request());
    expect(mocks.authorize).toHaveBeenCalledWith([
      "licitacoes.clientes.criar",
      "licitacoes.clientes.editar",
    ]);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toMatchObject({
      situacaoCadastral: "BAIXADA",
    });
  });
  it.each([
    ["INVALIDO", 400],
    ["NAO_ENCONTRADO", 404],
    ["INDISPONIVEL", 503],
  ] as const)("mapeia %s", async (code, status) => {
    mocks.consult.mockRejectedValue(new CnpjLookupError(code));
    expect((await GET(request())).status).toBe(status);
  });
});
