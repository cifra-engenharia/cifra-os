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
      dtEncExec: new Date(),
      dtEncVigCont: new Date(),
      renovavel: null,
      reajusteDisp: null,
      adtRecomendado: null,
      valorContratual: null,
      saldoEstimado: null,
      percExecutado: null,
      tpGarantia: null,
      valorGarantia: null,
      vigGarantia: null,
      nvAlerta: null,
      obs: null,
      ativo: true,
      versao: 1,
      vigencia: null,
      vigenciaConfiguration: { status: "VALIDA", problemas: [] },
    },
  });
});
describe("GET /api/licitacoes/contratos/[id]/edicao", () => {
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
