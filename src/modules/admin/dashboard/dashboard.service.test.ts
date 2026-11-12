import { describe, expect, it, vi } from "vitest";
import { DashboardService } from "./dashboard.service";
import type { DashboardRepository } from "./dashboard.repository";

const now = new Date("2026-11-12T15:00:00Z");
function fixture(permissions: string[] = []) {
  const read = vi.fn<DashboardRepository["read"]>().mockResolvedValue({});
  const authorize = vi
    .fn()
    .mockResolvedValue({ permissions: new Set(permissions) });
  const clock = vi.fn(() => now);
  return {
    read,
    authorize,
    clock,
    service: new DashboardService({ read }, authorize, clock),
  };
}
describe("dashboard administrativo", () => {
  it("exige acesso antes de consultar ou calcular indicadores", async () => {
    const f = fixture();
    f.authorize.mockRejectedValue(new Error("ACCESS_DENIED"));
    await expect(f.service.read()).rejects.toThrow("ACCESS_DENIED");
    expect(f.authorize).toHaveBeenCalledWith("admin.dashboard.visualizar");
    expect(f.read).not.toHaveBeenCalled();
    expect(f.clock).not.toHaveBeenCalled();
  });
  it("dashboard sozinho não concede fontes ou atalhos", async () => {
    const f = fixture(["admin.dashboard.visualizar"]);
    const result = await f.service.read();
    expect(f.read).not.toHaveBeenCalled();
    expect(result).toEqual({
      atualizadoEm: now.toISOString(),
      inicio: "2026-11-05T15:00:00.000Z",
      capabilities: { criarUsuario: false, perfis: false },
    });
  });
  it("Admin recebe as fontes e uma única janela de 168 horas", async () => {
    const f = fixture(["*"]);
    await f.service.read();
    expect(f.clock).toHaveBeenCalledTimes(1);
    expect(f.read).toHaveBeenCalledWith({
      usuarios: true,
      pendencias: true,
      auditoria: true,
      inicio: new Date("2026-11-05T15:00:00Z"),
      fim: now,
    });
  });
  it.each([
    ["admin.usuarios.visualizar", "usuarios"],
    ["admin.pendencias.visualizar", "pendencias"],
    ["admin.auditoria.gerenciar", "auditoria"],
  ])("consulta somente a fonte de %s", async (permission, source) => {
    const f = fixture([permission]);
    await f.service.read();
    expect(f.read.mock.calls[0][0]).toMatchObject({
      usuarios: source === "usuarios",
      pendencias: source === "pendencias",
      auditoria: source === "auditoria",
    });
  });
  it("atalho de criação exige acesso ao destino e permissão de criar", async () => {
    const f = fixture(["admin.usuarios.criar", "admin.perfis.visualizar"]);
    expect((await f.service.read()).capabilities).toEqual({
      criarUsuario: false,
      perfis: true,
    });
    f.authorize.mockResolvedValue({
      permissions: new Set([
        "admin.usuarios.criar",
        "admin.usuarios.visualizar",
      ]),
    });
    expect((await f.service.read()).capabilities.criarUsuario).toBe(true);
  });
  it("sanitiza eventos sem propagar texto livre ou campos internos", async () => {
    const f = fixture(["*"]);
    f.read.mockResolvedValue({
      auditoria: {
        total: 2,
        alta: 2,
        eventos: [
          {
            id: "1",
            entidade: "USUARIO",
            acao: "CRIACAO",
            resumo: "senha=NAO_EXIBIR",
            createdAt: now,
          },
          {
            id: "2",
            entidade: "LEGADO",
            acao: "RAW",
            resumo: "token=NAO_EXIBIR",
            createdAt: now,
          },
        ],
      },
    });
    const result = await f.service.read();
    expect(result.auditoria?.eventos).toEqual([
      { id: "1", resumo: "Usuário: criação.", createdAt: now.toISOString() },
      {
        id: "2",
        resumo: "Evento administrativo de alta criticidade",
        createdAt: now.toISOString(),
      },
    ]);
    expect(JSON.stringify(result)).not.toContain("NAO_EXIBIR");
  });
  it("propaga falha de consulta, sem converter em zero", async () => {
    const f = fixture(["*"]);
    f.read.mockRejectedValue(new Error("DATABASE_UNAVAILABLE"));
    await expect(f.service.read()).rejects.toThrow("DATABASE_UNAVAILABLE");
  });
});
