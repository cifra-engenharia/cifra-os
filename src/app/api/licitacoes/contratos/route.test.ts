import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const mocks = vi.hoisted(() => ({
  requirePermissionContext: vi.fn(),
  list: vi.fn(),
}));

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermissionContext: mocks.requirePermissionContext,
}));
vi.mock("@/modules/licitacoes/contratos/runtime", () => ({
  createContratoRuntime: () => ({ contratos: { list: mocks.list } }),
}));

import { GET } from "./route";

const listResult = {
  items: [
    {
      id: "contrato-id",
      codigo: "ct-001",
      nomeFantasia: "Operação Agreste",
      contrato: "Contrato Administrativo nº 001/2026",
      cliente: { id: "cliente-id", nome: "Compesa" },
      estado: { id: "estado-id", uf: "PE", nome: "Pernambuco" },
      gestor: { id: "gestor-id", nome: "Maria Gestora" },
      situacao: "ATIVO",
      dtInicioCont: new Date("2026-01-01T00:00:00.000Z"),
      dtEncVigCont: new Date("2026-12-31T00:00:00.000Z"),
      ativo: true,
      valorContratual: "125000.50",
      vigencia: {
        diasRestantesVigencia: 128,
        statusVigencia: "REGULAR",
        semaforo: "VERDE",
      },
    },
  ],
  total: 1,
  pagina: 1,
  totalPages: 1,
  filters: {
    busca: "",
    status: "TODOS",
    situacao: "TODAS",
    estadoId: null,
    clienteId: null,
    gestorId: null,
    diretorId: null,
    statusVigencia: "TODOS",
    semaforo: "TODOS",
    pagina: 1,
  },
  references: { estados: [], clientes: [], gestores: [], diretores: [] },
  vigenciaConfiguration: { status: "VALIDA", problemas: [] },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.list.mockResolvedValue(listResult);
});

describe("GET /api/licitacoes/contratos", () => {
  it("protege a consulta e nunca retorna o valor real sem permissão financeira", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "REGULAR" },
      permissions: new Set(["licitacoes.contratos.visualizar"]),
    });

    const response = await GET(
      new Request("http://localhost/api/licitacoes/contratos?status=ATIVO"),
    );

    expect(mocks.list).toHaveBeenCalledWith(
      { status: "ATIVO" },
      { includeFinancial: false },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.json()).resolves.toMatchObject({
      canViewValues: false,
      canViewVigencia: false,
      canCreate: false,
      vigenciaConfiguration: { status: "VALIDA" },
      items: [
        {
          nomeFantasia: "Operação Agreste",
          valorContratual: null,
          vigencia: { statusVigencia: "REGULAR", semaforo: "VERDE" },
        },
      ],
    });
  });

  it("retorna o valor contratual quando a permissão financeira também existe", async () => {
    mocks.requirePermissionContext.mockResolvedValue({
      user: { tipoUsuario: "REGULAR" },
      permissions: new Set([
        "licitacoes.contratos.visualizar",
        "licitacoes.contratos.visualizar_valores",
        "licitacoes.configuracoes_vigencia.visualizar",
        "licitacoes.contratos.criar",
        "licitacoes.contratos.editar_valor",
      ]),
    });

    const response = await GET(
      new Request("http://localhost/api/licitacoes/contratos"),
    );

    expect(mocks.list).toHaveBeenCalledWith({}, { includeFinancial: true });
    await expect(response.json()).resolves.toMatchObject({
      canViewValues: true,
      canViewVigencia: true,
      canCreate: true,
      items: [{ valorContratual: "125000.50" }],
    });
  });

  it("bloqueia chamada direta sem permissão de consulta", async () => {
    mocks.requirePermissionContext.mockRejectedValue(
      new AuthorizationError("ACCESS_DENIED"),
    );

    const response = await GET(
      new Request("http://localhost/api/licitacoes/contratos"),
    );

    expect(response.status).toBe(403);
    expect(mocks.list).not.toHaveBeenCalled();
  });
});
