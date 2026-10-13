import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({
  requirePermissionContext: vi.fn(),
  editContext: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermissionContext: mocks.requirePermissionContext,
}));
vi.mock("@/modules/licitacoes/contratos/runtime", () => ({
  createContratoRuntime: () => ({
    contratos: { editContext: mocks.editContext },
  }),
}));
import { GET } from "./route";

const params = Promise.resolve({ id: "b867b75a-1a47-4ee4-a319-c182ae20bfa4" });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermissionContext.mockResolvedValue({
    user: { tipoUsuario: "OPERADOR" },
    permissions: new Set(["licitacoes.contratos.editar"]),
  });
  mocks.editContext.mockResolvedValue({
    references: { estados: [], clientes: [], gestores: [], diretores: [] },
    detail: {
      id: "contrato",
      codigo: "ctr",
      nomeFantasia: "Nome",
      contrato: "Formal",
      cliente: { id: "cliente", nome: "Cliente" },
      estado: { id: "estado", uf: "PE", nome: "Pernambuco" },
      gestor: { id: "gestor", nome: "Gestor" },
      diretor: { id: "diretor", nome: "Diretor" },
      situacao: "ATIVO",
      dtInicioCont: new Date(),
      dtInicioVigCont: new Date(),
      dtEncExec: new Date(),
      dtEncVigCont: new Date(),
      reajusteDisp: null,
      adtRecomendado: null,
      valorContratual: null,
      saldoEstimado: null,
      percExecutado: null,
      garantias: [],
      obs: null,
      ativo: true,
      versao: 1,
      vigencia: null,
    },
  });
});
describe("GET /api/licitacoes/contratos/[id]/edicao", () => {
  it("serializa todas as garantias e protege cada valor sem visualizar_valores", async () => {
    const base = await mocks.editContext();
    mocks.editContext.mockResolvedValue({
      ...base,
      detail: {
        ...base.detail,
        garantias: [
          {
            id: "primeira",
            posicao: 0,
            tpGarantia: "Seguro",
            valorGarantia: "150",
            vigGarantia: new Date("2026-12-31"),
          },
          {
            id: "segunda",
            posicao: 1,
            tpGarantia: "Caução",
            valorGarantia: "300",
            vigGarantia: null,
          },
        ],
      },
    });
    const response = await GET(new Request("http://localhost"), { params });
    const body = await response.json();
    expect(body.contrato.garantias).toEqual([
      {
        id: "primeira",
        posicao: 0,
        tpGarantia: "Seguro",
        valorGarantia: null,
        vigGarantia: "2026-12-31T00:00:00.000Z",
      },
      {
        id: "segunda",
        posicao: 1,
        tpGarantia: "Caução",
        valorGarantia: null,
        vigGarantia: null,
      },
    ]);
    expect(body.contrato).not.toHaveProperty("valorGarantia");
  });
  it("exige editar e não libera campos financeiros por inferência", async () => {
    const response = await GET(new Request("http://localhost"), { params });
    expect(mocks.requirePermissionContext).toHaveBeenCalledWith(
      "licitacoes.contratos.editar",
    );
    expect(mocks.editContext).toHaveBeenCalledWith(
      await params.then((x) => x.id),
      { includeFinancial: false },
    );
    await expect(response.json()).resolves.toMatchObject({
      canViewValues: false,
      canEditValues: false,
      contrato: { valorContratual: null },
    });
  });
  it("não consulta dados quando a autorização falha", async () => {
    mocks.requirePermissionContext.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );
    const response = await GET(new Request("http://localhost"), { params });
    expect(response.status).toBe(403);
    expect(mocks.editContext).not.toHaveBeenCalled();
  });
});
