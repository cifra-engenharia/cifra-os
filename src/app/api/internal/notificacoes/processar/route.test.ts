import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ processar: vi.fn(), runtime: vi.fn() }));
vi.mock("@/modules/admin/notificacoes/entregas.runtime", () => ({
  createEntregaRuntime: mocks.runtime,
}));
import { POST } from "./route";
const secret = "segredo-exclusivo-sintetico-de-testes-123456";
function request(
  auth?: string,
  url = "http://localhost/api/internal/notificacoes/processar",
  body?: string,
) {
  return new Request(url, {
    method: "POST",
    headers: auth ? { Authorization: auth } : {},
    body,
  });
}
beforeEach(() => {
  vi.stubEnv("NOTIFICACOES_PROCESSAMENTO_SECRET", secret);
  vi.stubEnv("NOTIFICACOES_EMAIL_ATIVO", "true");
  vi.stubEnv("NOTIFICACOES_SMTP_HOST", "smtp.example.test");
  vi.stubEnv("NOTIFICACOES_SMTP_USER", "conta@example.test");
  vi.stubEnv("NOTIFICACOES_SMTP_PASS", "senha-sintetica");
  vi.stubEnv("NOTIFICACOES_SMTP_FROM", "conta@example.test");
  mocks.runtime.mockResolvedValue({ processar: mocks.processar });
  mocks.processar.mockResolvedValue({ enviadas: 1 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
describe("endpoint técnico de notificações", () => {
  it.each([
    ["runtime", "ENOENT"],
    ["processamento", "P2028"],
  ])(
    "registra etapa %s e código seguro sem alterar resposta pública",
    async (stage, code) => {
      const info = vi.spyOn(console, "info").mockImplementation(() => {});
      try {
        const failure = Object.assign(
          new Error("senha=bruto conteudo-privado"),
          { code, path: "caminho-privado" },
        );
        if (stage === "runtime") mocks.runtime.mockRejectedValueOnce(failure);
        else mocks.processar.mockRejectedValueOnce(failure);
        const response = await POST(request(`Bearer ${secret}`));
        const body = await response.json();
        expect(response.status).toBe(503);
        expect(
          info.mock.calls.map(([line]) => JSON.parse(line as string)).at(-1),
        ).toMatchObject({
          correlationId: body.correlationId,
          context: { stage, error: { type: "Error", code } },
        });
        expect(body).not.toHaveProperty("context");
        expect(JSON.stringify([body, info.mock.calls])).not.toMatch(
          /senha=bruto|conteudo-privado|caminho-privado/,
        );
      } finally {
        info.mockRestore();
      }
    },
  );

  it("identifica falha de configuração sem iniciar o runtime", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      vi.stubEnv("NOTIFICACOES_SMTP_HOST", "");
      expect((await POST(request(`Bearer ${secret}`))).status).toBe(503);
      expect(
        info.mock.calls.map(([line]) => JSON.parse(line as string)).at(-1),
      ).toMatchObject({
        context: { stage: "configuracao", error: { type: "Error" } },
      });
      expect(mocks.runtime).not.toHaveBeenCalled();
    } finally {
      info.mockRestore();
    }
  });

  it("limita leitura de corpo sem dados a um segundo e cancela stream", async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    const stream = new ReadableStream({ cancel });
    const req = new Request(
      "http://localhost/api/internal/notificacoes/processar",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}` },
        body: stream,
        duplex: "half",
      } as RequestInit,
    );
    const pending = POST(req);
    await vi.advanceTimersByTimeAsync(1_000);
    expect((await pending).status).toBe(400);
    expect(cancel).toHaveBeenCalledOnce();
    expect(mocks.runtime).not.toHaveBeenCalled();
  });
  it("aceita stream vazio de um POST real do Node.js", async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.close();
      },
    });
    const req = new Request(
      "http://localhost/api/internal/notificacoes/processar",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}` },
        body: stream,
        duplex: "half",
      } as RequestInit,
    );
    expect((await POST(req)).status).toBe(200);
  });
  it.each([undefined, "Bearer errado", "Basic abc", `Bearer ${secret}x`])(
    "recusa segredo inválido: %s",
    async (auth) => {
      const response = await POST(request(auth));
      expect(response.status).toBe(401);
      expect(response.headers.get("Cache-Control")).toContain("no-store");
      expect(mocks.runtime).not.toHaveBeenCalled();
    },
  );
  it("sem segredo retorna 503 e não usa sessão nem acessa banco", async () => {
    vi.stubEnv("NOTIFICACOES_PROCESSAMENTO_SECRET", "");
    expect((await POST(request())).status).toBe(503);
    expect(mocks.runtime).not.toHaveBeenCalled();
  });
  it("desligado preserva fila e não instancia runtime", async () => {
    vi.stubEnv("NOTIFICACOES_EMAIL_ATIVO", "false");
    const response = await POST(request(`Bearer ${secret}`));
    expect(response.status).toBe(200);
    expect(mocks.runtime).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({ processadas: 0 });
  });
  it("retorna somente contadores e correlação gerada no servidor", async () => {
    const response = await POST(request(`Bearer ${secret}`));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result).toMatchObject({
      enviadas: 1,
      correlationId: expect.any(String),
    });
    expect(JSON.stringify(result)).not.toMatch(/smtp|senha|example|segredo/);
    expect(mocks.processar).toHaveBeenCalledWith();
  });
  it.each([
    ["http://localhost/api/internal/notificacoes/processar?email=x", undefined],
    [
      "http://localhost/api/internal/notificacoes/processar",
      '{"email":"outro@example.test"}',
    ],
  ])("recusa parâmetros e corpo", async (url, body) => {
    expect((await POST(request(`Bearer ${secret}`, url, body))).status).toBe(
      400,
    );
    expect(mocks.runtime).not.toHaveBeenCalled();
  });
  it("configuração SMTP inválida impede processamento", async () => {
    vi.stubEnv("NOTIFICACOES_SMTP_HOST", "");
    expect((await POST(request(`Bearer ${secret}`))).status).toBe(503);
    expect(mocks.runtime).not.toHaveBeenCalled();
  });
  it("falha não expõe erro bruto em logs ou resposta", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.processar.mockRejectedValue(
      new Error("senha=segredo token=bruto conteudo-privado"),
    );
    const response = await POST(request(`Bearer ${secret}`));
    expect(response.status).toBe(503);
    expect(
      JSON.stringify([await response.json(), log.mock.calls, error.mock.calls]),
    ).not.toMatch(/conteudo-privado|segredo|token=bruto/);
    log.mockRestore();
    error.mockRestore();
  });
});
