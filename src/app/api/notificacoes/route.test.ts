import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { NotificacaoError } from "@/modules/admin/notificacoes/notificacoes.service";
const mocks = vi.hoisted(() => ({
  listar: vi.fn(),
  contarNovas: vi.fn(),
  alterar: vi.fn(),
}));
vi.mock("@/modules/admin/notificacoes/runtime", () => ({
  createNotificacaoRuntime: () => mocks,
}));
import { GET } from "./route";
import { GET as count } from "./contador/route";
import { POST } from "./[id]/route";
let output: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.clearAllMocks();
  output = vi.spyOn(console, "info").mockImplementation(() => {});
  mocks.listar.mockResolvedValue({ items: [], total: 0 });
  mocks.contarNovas.mockResolvedValue(4);
  mocks.alterar.mockResolvedValue({ id: randomUUID(), status: "LIDA" });
});
afterEach(() => vi.restoreAllMocks());
const request = () =>
  new Request("http://localhost/api/notificacoes?status=NOVA&pagina=2");
const id = randomUUID();
function mutate(body: unknown = { acao: "LER" }) {
  return POST(
    new Request(`http://localhost/api/notificacoes/${id}`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}
it("lista e conta com no-store e correlação criada no servidor", async () => {
  const res = await GET(request());
  expect(res.status).toBe(200);
  expect(mocks.listar).toHaveBeenCalledWith({ status: "NOVA", pagina: "2" });
  expect(res.headers.get("cache-control")).toBe("private, no-store");
  expect(res.headers.get("x-correlation-id")).toMatch(/^[0-9a-f-]{36}$/);
  expect(await (await count()).json()).toEqual({ novas: 4 });
});
it("muta somente ID e ação, com correlação própria", async () => {
  const res = await mutate();
  expect(res.status).toBe(200);
  expect(mocks.alterar).toHaveBeenCalledWith(
    id,
    { acao: "LER" },
    { requestId: res.headers.get("x-correlation-id") },
  );
});
it.each([
  ["AUTHENTICATION_REQUIRED", 401],
  ["ACCESS_DENIED", 403],
] as const)(
  "retorna erro seguro para %s em todas as entradas",
  async (code, status) => {
    for (const method of [mocks.listar, mocks.contarNovas, mocks.alterar])
      method.mockRejectedValue(new AuthorizationError(code));
    const results = [await GET(request()), await count(), await mutate()];
    for (const res of results) {
      expect(res.status).toBe(status);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
    }
  },
);
it.each([
  ["NOTIFICACAO_NAO_ENCONTRADA", 404],
  ["NOTIFICACAO_NAO_LIDA", 409],
  ["NOTIFICACAO_ENTRADA_INVALIDA", 400],
] as const)("mapeia %s sem conteúdo", async (code, status) => {
  mocks.alterar.mockRejectedValue(new NotificacaoError(code));
  expect((await mutate()).status).toBe(status);
});
it("não expõe erro inesperado nem texto do aviso em logs", async () => {
  mocks.alterar.mockRejectedValue(
    new Error("conteudo-sensivel-ficticio token-ficticio"),
  );
  const res = await mutate({
    acao: "LER",
    conteudo: "conteudo-sensivel-ficticio",
  });
  expect(res.status).toBe(500);
  expect(await res.text()).not.toMatch(/sensivel|token-ficticio/);
  expect(JSON.stringify(output.mock.calls)).not.toMatch(
    /sensivel|token-ficticio/,
  );
});
it("rejeita JSON malformado", async () => {
  const res = await POST(
    new Request("http://localhost/api/notificacoes/invalid", {
      method: "POST",
      body: "{",
    }),
    { params: Promise.resolve({ id }) },
  );
  expect(res.status).toBe(400);
  expect(mocks.alterar).not.toHaveBeenCalled();
});
