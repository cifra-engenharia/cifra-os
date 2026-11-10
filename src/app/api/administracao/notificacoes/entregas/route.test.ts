import { beforeEach, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { ReenvioError } from "@/modules/admin/notificacoes/reenvios.contracts";
const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  list: vi.fn(),
  detail: vi.fn(),
  schedule: vi.fn(),
}));
vi.mock("@/modules/admin/notificacoes/reenvios.runtime", () => ({
  authorizeReenvios: mocks.authorize,
  createReenvioRuntime: () => mocks,
}));
vi.mock("@/core/config/env-server", () => ({
  getAppUrl: () => "http://localhost:3100",
}));
import { GET } from "./route";
import { GET as detail } from "./[id]/route";
import { POST } from "./[id]/reenvios/route";
const id = "10000000-0000-4000-8000-000000000001";
const url = "http://localhost:3100/api/administracao/notificacoes/entregas";
const ctx = { params: Promise.resolve({ id }) };
const request = (origin = "http://localhost:3100", body = "{}") =>
  new Request(`${url}/${id}/reenvios`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body,
  });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorize.mockResolvedValue({ usuarioId: id });
  mocks.list.mockResolvedValue({ items: [] });
  mocks.detail.mockResolvedValue({ id });
  mocks.schedule.mockResolvedValue({ id, numero: 2, resultado: null });
});
it("nega as três operações sem autorização e não revela erros internos", async () => {
  const error = new AuthorizationError("ACCESS_DENIED");
  mocks.authorize.mockRejectedValue(error);
  mocks.list.mockRejectedValue(error);
  mocks.detail.mockRejectedValue(error);
  expect((await GET(new Request(url))).status).toBe(403);
  expect((await detail(new Request(url), ctx)).status).toBe(403);
  expect((await POST(request(), ctx)).status).toBe(403);
  expect(mocks.schedule).not.toHaveBeenCalled();
});
it("rejeita origem externa, origem ausente e JSON inválido", async () => {
  expect((await POST(request("https://outro.test"), ctx)).status).toBe(403);
  expect((await POST(request(""), ctx)).status).toBe(403);
  expect((await POST(request("http://localhost:3100", "{"), ctx)).status).toBe(
    400,
  );
  expect(mocks.schedule).not.toHaveBeenCalled();
});
it("resposta privada, correlação gerada no servidor e agendamento sem SMTP", async () => {
  const response = await POST(request(), ctx);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(mocks.schedule).toHaveBeenCalledWith(
    id,
    {},
    response.headers.get("x-correlation-id"),
  );
  expect(await response.json()).toEqual({
    id,
    numero: 2,
    resultado: "AGENDADA",
  });
});
it("mapeia conflito/ausência e sanitiza falha desconhecida", async () => {
  mocks.schedule.mockRejectedValue(new ReenvioError("CONFLITO"));
  expect((await POST(request(), ctx)).status).toBe(409);
  mocks.detail.mockRejectedValue(new ReenvioError("NAO_ENCONTRADA"));
  expect((await detail(new Request(url), ctx)).status).toBe(404);
  mocks.schedule.mockRejectedValue(new Error("senha-sintetica-nao-publicar"));
  const response = await POST(request(), ctx);
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("senha-sintetica");
});
