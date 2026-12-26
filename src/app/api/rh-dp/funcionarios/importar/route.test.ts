import { it, expect, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { POST, GET } from "./route";
import { importar } from "@/modules/rh/funcionarios/importacao/importacao.service";
vi.mock("@/modules/rh/funcionarios/importacao/importacao.service", () => ({
  importar: vi.fn(),
}));
const authorize = vi.hoisted(() => vi.fn());
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: authorize,
}));
vi.mock("@/core/database/prisma", () => ({ prisma: {} }));
vi.mock("@/core/config/env-server", () => ({
  getAuthRateLimitHmacSecret: () => Buffer.alloc(32),
}));
it.each(["previa", "confirmar", "modelo"])(
  "exige permissão antes de ler o arquivo em %s",
  async (fase) => {
    authorize.mockRejectedValueOnce(new AuthorizationError("ACCESS_DENIED"));
    const request = new Request(
      "http://localhost/api/rh-dp/funcionarios/importar?modelo=csv",
      { headers: { "X-Importacao": fase } },
    );
    const result = await (fase === "modelo" ? GET : POST)(request);
    expect(authorize).toHaveBeenCalledWith("rh.funcionarios.importar");
    expect(result.status).toBe(403);
  },
);
it("baixa o modelo autorizado sem cache", async () => {
  authorize.mockResolvedValueOnce({ usuarioId: "rh" });
  const res = await GET(
    new Request("http://localhost/api/rh-dp/funcionarios/importar?modelo=csv"),
  );
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect((await res.text()).trim().split(";")).toHaveLength(20);
});
it("identifica falhas técnicas sem registrar conteúdo do arquivo ou do erro", async () => {
  authorize.mockResolvedValue({ usuarioId: "rh" });
  const modelo = await GET(new Request("http://localhost/?modelo=csv"));
  vi.mocked(importar).mockRejectedValueOnce(
    Object.assign(new Error("dado-privado"), {
      code: "P2010",
      meta: { code: "53200" },
    }),
  );
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const res = await POST(
      new Request("http://localhost/", {
        method: "POST",
        headers: {
          "X-Importacao": "confirmar",
          "X-Previa": "segredo",
          "X-Arquivo": "privado.csv",
        },
        body:
          (await modelo.text()).trim() +
          "\n" +
          ["dado-privado", ...Array(19).fill("")].join(";"),
      }),
    );
    expect(res.status).toBe(500);
    const resposta = await res.json();
    expect(resposta.correlationId).toMatch(/^[a-f0-9-]{36}$/);
    expect(log).toHaveBeenCalledOnce();
    const registrado = JSON.stringify(log.mock.calls);
    expect(registrado).toContain(resposta.correlationId);
    expect(registrado).toContain("53200");
    expect(registrado + JSON.stringify(resposta)).not.toMatch(
      /privado|segredo/,
    );
  } finally {
    log.mockRestore();
  }
});
