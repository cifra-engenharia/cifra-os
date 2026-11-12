import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { AuditExportLimitError } from "./consulta.service";
import { RetencaoHistoryError } from "./retencao.service";
const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  list: vi.fn(),
  detail: vi.fn(),
  export: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: mocks.authorize,
}));
vi.mock("./runtime", () => ({ createAuditQueryRuntime: () => mocks }));
import { GET as list } from "@/app/api/administracao/auditoria/route";
import { GET as detail } from "@/app/api/administracao/auditoria/[id]/route";
import { GET as exportCsv } from "@/app/api/administracao/auditoria/exportar/route";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorize.mockResolvedValue({ usuarioId: "actor" });
});
describe("endpoints de auditoria", () => {
  const request = () =>
    new Request("http://localhost/api/administracao/auditoria?acao=CRIACAO");
  it.each([401, 403])("nega acesso direto com %s", async (status) => {
    mocks.authorize.mockRejectedValue(
      new AuthorizationError(
        status === 401 ? "AUTHENTICATION_REQUIRED" : "ACCESS_DENIED",
      ),
    );
    for (const response of [
      await list(request()),
      await detail(request(), { params: Promise.resolve({ id: "id" }) }),
      await exportCsv(request()),
    ]) {
      expect(response.status).toBe(status);
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    }
    expect(mocks.list).not.toHaveBeenCalled();
    expect(mocks.detail).not.toHaveBeenCalled();
    expect(mocks.export).not.toHaveBeenCalled();
  });
  it("retorna lista autorizada e cache privado", async () => {
    mocks.list.mockResolvedValue({ items: [], total: 0 });
    const response = await list(request());
    expect(response.status).toBe(200);
    expect(mocks.authorize).toHaveBeenCalledWith("admin.auditoria.gerenciar");
    expect(mocks.list).toHaveBeenCalledWith({ acao: "CRIACAO" });
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
  it("retorna 404 sem indicar existência em outro módulo", async () => {
    mocks.detail.mockResolvedValue(null);
    expect(
      (await detail(request(), { params: Promise.resolve({ id: "id" }) }))
        .status,
    ).toBe(404);
  });
  it("exporta como anexo e não expõe falhas internas", async () => {
    mocks.export.mockResolvedValue("\uFEFFCSV");
    const response = await exportCsv(request());
    expect(response.headers.get("Content-Type")).toContain("text/csv");
    expect(response.headers.get("Content-Disposition")).toContain("attachment");
    mocks.export.mockRejectedValue(new AuditExportLimitError());
    expect((await exportCsv(request())).status).toBe(422);
    mocks.export.mockRejectedValue(new Error("secret=xxx"));
    expect(await (await exportCsv(request())).text()).not.toContain("xxx");
    mocks.list.mockRejectedValue(new RetencaoHistoryError());
    expect((await list(request())).status).toBe(500);
  });
});
