import { beforeEach, expect, it, vi } from "vitest";
import { GET as lista, POST } from "@/app/api/gti/portais/route";
import { GET as detalhe, PATCH } from "@/app/api/gti/portais/[id]/route";
import { PATCH as situacao } from "@/app/api/gti/portais/[id]/status/route";
import { GET as busca } from "@/app/api/gti/portais/responsaveis/route";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { visualizar, gerenciar } from "./portais.service";
const { autorizar, salvar } = vi.hoisted(() => ({
  autorizar: vi.fn(),
  salvar: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: autorizar,
}));
vi.mock("@/core/database/prisma", () => ({ prisma: {} }));
vi.mock("./portais.repository", () => ({
  PortalRepository: class {
    salvar = salvar;
  },
}));
const id = "0247f18b-2744-48c8-a5b6-acfee95cd390";
const ctx = { params: Promise.resolve({ id }) };
const req = (data: unknown) =>
  new Request("http://localhost/api/gti/portais", {
    method: "POST",
    body: JSON.stringify(data),
  });
beforeEach(() => vi.clearAllMocks());
it.each([
  ["portais.administracao.alterar_status", () => situacao(req({}), ctx)],
  [visualizar, () => lista()],
  [visualizar, () => detalhe(req({}), ctx)],
  [gerenciar, () => busca(req({}))],
  [gerenciar, () => POST(req({}))],
  [gerenciar, () => PATCH(req({}), ctx)],
] as const)("exige %s antes de acessar dados", async (permissao, executar) => {
  autorizar.mockRejectedValue(new AuthorizationError("ACCESS_DENIED"));
  expect((await executar()).status).toBe(403);
  expect(autorizar).toHaveBeenCalledWith(permissao);
  expect(salvar).not.toHaveBeenCalled();
});
it.each([{ ativo: true }, { perfis: [] }, { versaoAcessos: 2 }])(
  "recusa campos de situação ou acesso",
  async (extra) => {
    autorizar.mockResolvedValue({ usuarioId: id });
    const response = await PATCH(
      req({
        nome: "Portal",
        tipo: "PAINEIS_BI",
        versao: 1,
        itens: [],
        locais: [],
        ...extra,
      }),
      ctx,
    );
    expect(response.status).toBe(400);
    expect(salvar).not.toHaveBeenCalled();
  },
);
