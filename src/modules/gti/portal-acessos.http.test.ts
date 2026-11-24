import { beforeEach, describe, expect, it, vi } from "vitest";
import * as porPortal from "@/app/api/gti/portais/[id]/perfis/route";
import * as porPerfil from "@/app/api/gti/perfis/[id]/portais/route";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { gerenciarAcessos } from "./portal-acessos.service";
import { PortalError, visualizar } from "./portais.service";

const {
  requireAnyPermission,
  requirePermission,
  hasPermission,
  obter,
  salvar,
} = vi.hoisted(() => ({
  requireAnyPermission: vi.fn(),
  requirePermission: vi.fn(),
  hasPermission: vi.fn(),
  obter: vi.fn(),
  salvar: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAnyPermission,
  requirePermission,
  hasPermission,
}));
vi.mock("@/core/database/prisma", () => ({ prisma: {} }));
vi.mock("./portal-acessos.repository", () => ({
  PortalAcessosRepository: class {
    obter = obter;
    salvar = salvar;
  },
}));

const id = "0247f18b-2744-48c8-a5b6-acfee95cd390";
const opcao = "c1c7eec1-615e-4619-8b49-9244235e4cca";
const executor = "9247f18b-2744-48c8-a5b6-acfee95cd390";
const contexto = { params: Promise.resolve({ id }) };
const url = "http://localhost/api/gti/acessos";
const alteracao = {
  versao: 0,
  adicionar: [opcao],
  remover: [],
  portais: [{ id, versao: 1 }],
};
const patch = (dados: unknown) =>
  new Request(url, { method: "PATCH", body: JSON.stringify(dados) });

beforeEach(() => vi.resetAllMocks());

describe.each([
  ["portal", porPortal],
  ["perfil", porPerfil],
] as const)("acessos por %s", (eixo, rota) => {
  it.each([
    ["AUTHENTICATION_REQUIRED", 401],
    ["ACCESS_DENIED", 403],
  ] as const)(
    "recusa leitura e gravação antes de consultar vínculos (%s)",
    async (codigo, status) => {
      requireAnyPermission.mockRejectedValue(new AuthorizationError(codigo));
      requirePermission.mockRejectedValue(new AuthorizationError(codigo));
      expect((await rota.GET(new Request(url), contexto)).status).toBe(status);
      expect((await rota.PATCH(patch(alteracao), contexto)).status).toBe(
        status,
      );
      expect(requireAnyPermission).toHaveBeenCalledWith([
        visualizar,
        gerenciarAcessos,
      ]);
      expect(requirePermission).toHaveBeenCalledWith(gerenciarAcessos);
      expect(obter).not.toHaveBeenCalled();
      expect(salvar).not.toHaveBeenCalled();
    },
  );

  it.each([false, true])(
    "consulta opções apenas quando a edição é autorizada (%s)",
    async (podeEditar) => {
      requireAnyPermission.mockResolvedValue({ usuarioId: executor });
      hasPermission.mockResolvedValue(podeEditar);
      obter.mockResolvedValue({ versao: 0, opcoes: [] });
      const resposta = await rota.GET(new Request(url), contexto);
      expect(resposta.headers.get("cache-control")).toBe("private, no-store");
      expect(await resposta.json()).toEqual({
        selecao: { versao: 0, opcoes: [] },
        podeEditar,
      });
      expect(hasPermission).toHaveBeenCalledWith(gerenciarAcessos);
      expect(obter).toHaveBeenCalledWith({ eixo, id }, podeEditar);
    },
  );

  it("usa o executor da sessão e retorna o conflito da prévia", async () => {
    requirePermission.mockResolvedValue({ usuarioId: executor });
    salvar.mockRejectedValue(new PortalError("Recarregue os acessos.", 409));
    const resposta = await rota.PATCH(patch(alteracao), contexto);
    expect(resposta.status).toBe(409);
    expect(salvar).toHaveBeenCalledWith(
      { eixo, id },
      alteracao,
      executor,
      resposta.headers.get("x-correlation-id"),
    );
  });

  it.each([
    { executor },
    { remover: [opcao.toUpperCase()] },
    { adicionar: [] },
  ])(
    "recusa alterações sem diferença válida ou com campos extras",
    async (extra) => {
      requirePermission.mockResolvedValue({ usuarioId: executor });
      expect(
        (await rota.PATCH(patch({ ...alteracao, ...extra }), contexto)).status,
      ).toBe(400);
      expect(salvar).not.toHaveBeenCalled();
    },
  );
});
