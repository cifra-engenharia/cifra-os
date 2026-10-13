import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({
  requirePermissionContext: vi.fn(),
  detail: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermissionContext: mocks.requirePermissionContext,
}));
vi.mock("@/modules/licitacoes/contratos/runtime", () => ({
  createContratoRuntime: () => ({ contratos: { detail: mocks.detail } }),
}));

import { GET } from "./route";

const id = "b867b75a-1a47-4ee4-a319-c182ae20bfa4";
const detail = {
  id,
  codigo: "CT-001",
  nomeFantasia: "Operação Agreste",
  contrato: "Contrato 001/2026",
  cliente: { id: "cliente", nome: "Compesa" },
  estado: { id: "estado", uf: "PE", nome: "Pernambuco" },
  gestor: { id: "gestor", nome: "Gestora" },
  diretor: { id: "diretor", nome: "Diretora" },
  situacao: "ATIVO",
  dtInicioCont: new Date("2026-01-01T00:00:00.000Z"),
  dtInicioVigCont: new Date("2026-01-01T00:00:00.000Z"),
  dtEncExec: new Date("2026-11-30T00:00:00.000Z"),
  dtEncVigCont: new Date("2026-12-31T00:00:00.000Z"),
  reajusteDisp: false,
  adtRecomendado: null,
  valorContratual: "1000.00",
  saldoEstimado: "400.00",
  percExecutado: "60.00",
  garantias: [
    {
      id: "22222222-2222-4222-8222-222222222222",
      posicao: 0,
      tpGarantia: "Seguro",
      valorGarantia: "100.00",
      vigGarantia: null,
    },
  ],
  obs: null,
  ativo: true,
  versao: 1,
  vigencia: {
    diasRestantesVigencia: 128,
    statusVigencia: "REGULAR",
    semaforo: "VERDE",
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.detail.mockResolvedValue(detail);
});
const call = () =>
  GET(new Request(`http://localhost/api/licitacoes/contratos/${id}`), {
    params: Promise.resolve({ id }),
  });

describe("GET /api/licitacoes/contratos/[id]", () => {
  it("faz redaction dos quatro campos financeiros antes do retorno", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "REGULAR" },
      permissions: new Set([
        "licitacoes.contratos.visualizar",
        "licitacoes.contratos.editar",
      ]),
    });
    const response = await call();
    expect(mocks.detail).toHaveBeenCalledWith(id, { includeFinancial: false });
    await expect(response.json()).resolves.toMatchObject({
      canViewValues: false,
      contrato: {
        valorContratual: null,
        saldoEstimado: null,
        percExecutado: null,
        garantias: [expect.objectContaining({ valorGarantia: null })],
      },
      capabilities: { editar: true, inativar: false, reativar: false },
    });
  });

  it("retorna valores e ações somente com as permissões correspondentes", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "REGULAR" },
      permissions: new Set([
        "licitacoes.contratos.visualizar",
        "licitacoes.contratos.visualizar_valores",
        "licitacoes.contratos.inativar",
      ]),
    });
    const response = await call();
    await expect(response.json()).resolves.toMatchObject({
      canViewValues: true,
      contrato: {
        valorContratual: "1000.00",
        saldoEstimado: "400.00",
        percExecutado: "60.00",
        garantias: [expect.objectContaining({ valorGarantia: "100.00" })],
      },
      capabilities: { editar: false, inativar: true, reativar: false },
    });
  });

  it("retorna 404 sem expor detalhes para id inexistente", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "REGULAR" },
      permissions: new Set(["licitacoes.contratos.visualizar"]),
    });
    mocks.detail.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
  });

  it("bloqueia chamada direta sem permissão", async () => {
    mocks.requirePermissionContext.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );
    expect((await call()).status).toBe(403);
    expect(mocks.detail).not.toHaveBeenCalled();
  });
});
