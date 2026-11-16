import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { PendenciaError } from "@/modules/admin/pendencias/pendencias.service";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  executar: vi.fn(),
  detalhar: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: mocks.auth,
}));
vi.mock("@/modules/admin/pendencias/runtime", () => ({
  createPendenciaRuntime: () => mocks,
}));
vi.mock("@/core/config/env-server", () => ({
  getAppUrl: () => "http://localhost",
}));
import { GET, POST } from "./route";
const id = randomUUID();
const route = { params: Promise.resolve({ id }) };
const request = (body: unknown, origin = "http://localhost") =>
  new Request(`http://localhost/api/administracao/pendencias/${id}`, {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "X-Correlation-ID": "forjado",
    },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ usuarioId: randomUUID() });
  mocks.executar.mockResolvedValue({ id });
});
it("autoriza escrita e utiliza correlação gerada no servidor", async () => {
  const res = await POST(request({ acao: "RESOLUCAO", versao: 1 }), route);
  expect(res.status).toBe(200);
  expect(mocks.auth).toHaveBeenCalledWith("admin.pendencias.resolver");
  expect(mocks.executar).toHaveBeenCalledWith(
    { id, acao: "RESOLUCAO", versao: 1 },
    { requestId: res.headers.get("x-correlation-id") },
  );
  expect(res.headers.get("x-correlation-id")).not.toBe("forjado");
});
it("nega chamadas diretas sem permissão", async () => {
  mocks.auth.mockRejectedValue(new AuthorizationError("ACCESS_DENIED"));
  expect((await POST(request({}), route)).status).toBe(403);
  expect(
    (
      await GET(
        new Request(`http://localhost/api/administracao/pendencias/${id}`),
        route,
      )
    ).status,
  ).toBe(403);
  expect(mocks.executar).not.toHaveBeenCalled();
  expect(mocks.detalhar).not.toHaveBeenCalled();
});
it("rejeita mutação entre origens", async () => {
  expect((await POST(request({}, "https://outra.test"), route)).status).toBe(
    403,
  );
  expect(mocks.executar).not.toHaveBeenCalled();
});
it("rejeita origem ausente antes de executar a mutação", async () => {
  const req = request({ acao: "RESOLUCAO", versao: 1 });
  req.headers.delete("origin");
  expect((await POST(req, route)).status).toBe(403);
  expect(mocks.executar).not.toHaveBeenCalled();
});
it("aceita origem pública configurada quando Next recebe a URL interna do gateway", async () => {
  const res = await POST(
    new Request(`http://127.0.0.1:3101/api/administracao/pendencias/${id}`, {
      method: "POST",
      headers: {
        origin: "http://localhost",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        acao: "COMENTARIO",
        comentario: "Conferência sintética",
        versao: 1,
      }),
    }),
    route,
  );
  expect(res.status).toBe(200);
  expect(mocks.executar).toHaveBeenCalledOnce();
});
it("não confia em origem externa coincidente com URL ou forwarded-host", async () => {
  const res = await POST(
    new Request(`https://outra.test/api/administracao/pendencias/${id}`, {
      method: "POST",
      headers: {
        origin: "https://outra.test",
        "x-forwarded-host": "localhost",
        "content-type": "application/json",
      },
      body: JSON.stringify({ acao: "RESOLUCAO", versao: 1 }),
    }),
    route,
  );
  expect(res.status).toBe(403);
  expect(mocks.executar).not.toHaveBeenCalled();
});
it("retorna conflito e referência do sucessor sem dados operacionais", async () => {
  const successorId = randomUUID();
  mocks.executar.mockRejectedValue(
    new PendenciaError("PENDENCIA_SUCESSOR_EXISTENTE", successorId),
  );
  const res = await POST(request({ acao: "REABERTURA", versao: 1 }), route);
  expect(res.status).toBe(409);
  expect(await res.json()).toMatchObject({ successorId });
});
it("não expõe erros internos", async () => {
  mocks.executar.mockRejectedValue(new Error("conteúdo privado"));
  const res = await POST(request({}), route);
  expect(res.status).toBe(500);
  expect(await res.text()).not.toContain("conteúdo privado");
});
