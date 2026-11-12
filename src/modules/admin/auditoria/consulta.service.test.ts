import { describe, expect, it, vi } from "vitest";
import { AuditQueryService } from "./consulta.service";
import type {
  AuditQueryRepository,
  AuditSnapshot,
} from "./consulta.repository";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
const snapshot = (): AuditSnapshot => ({
  items: [],
  total: 0,
  pagina: 1,
  references: { executores: [], entidades: [], acoes: [] },
  history: { configuracoes: [], eventos: [] },
});
describe("AuditQueryService", () => {
  it.each(["list", "detail", "export"] as const)(
    "autoriza %s antes de consultar",
    async (mode) => {
      const read = vi.fn();
      const service = new AuditQueryService({ read }, async () => {
        throw new AuthorizationError("ACCESS_DENIED");
      });
      await expect(service[mode]("input" as never)).rejects.toThrow(
        "Acesso não autorizado",
      );
      expect(read).not.toHaveBeenCalled();
    },
  );
  it("não exporta resultados acima do limite", async () => {
    const service = new AuditQueryService(
      { read: vi.fn().mockResolvedValue({ ...snapshot(), total: 10001 }) },
      vi.fn(),
    );
    await expect(service.export({})).rejects.toThrow("10 mil");
  });
  it("devolve 404 lógico para evento ausente", async () => {
    const service = new AuditQueryService(
      { read: vi.fn().mockResolvedValue(snapshot()) },
      vi.fn(),
    );
    expect(
      await service.detail("10000000-0000-4000-8000-000000000001"),
    ).toBeNull();
  });
  it("não expõe snapshots na listagem; detalhe e exportação são consultas próprias", async () => {
    const data = snapshot();
    data.items = [
      {
        id: "id",
        modulo: "ADMIN",
        entidade: "USUARIO",
        entidadeId: "id",
        acao: "ALTERACAO_STATUS",
        createdAt: new Date(),
        usuarioId: null,
        usuario: null,
        requestId: null,
        versaoEntidade: 1,
        resumo: null,
        criticidade: "NORMAL",
        camposAlterados: ["status"],
        dadosAnteriores: { status: "ATIVO" },
        dadosNovos: { status: "INATIVO" },
      },
    ];
    const repo: AuditQueryRepository = {
      read: vi.fn().mockResolvedValue(data),
    };
    const service = new AuditQueryService(repo, vi.fn());
    const result = await service.list({});
    expect(result.items[0]).not.toHaveProperty("dadosAnteriores");
    expect(result.items[0]).not.toHaveProperty("dadosNovos");
  });
});
