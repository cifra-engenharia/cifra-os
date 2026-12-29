import { it, vi, expect, afterEach } from "vitest";
import { obterFoto } from "./foto.server";
const origem = vi.hoisted(() =>
  vi.fn<(url: URL, signal: AbortSignal) => Promise<Response>>(),
);
vi.mock("./foto-netlify.server", () => ({ consultarAcervo: origem }));
const findUnique = vi.hoisted(() => vi.fn());
vi.mock("@/core/database/prisma", () => ({
  prisma: { usuario: { findUnique } },
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("valida visibilidade e usa só o identificador interno", async () => {
  vi.stubEnv("FOTOS_RH_URL", "https://fotos.example.test");
  vi.stubEnv("FOTOS_RH_TOKEN", "synthetic");
  const alvo = {
    exibirFoto: true,
    funcionarioId: "rh",
    tipoUsuario: "REGULAR",
    status: "INATIVO",
  };
  findUnique.mockResolvedValue(alvo);
  const fetch = vi.fn().mockResolvedValue(
    new Response(new Uint8Array([255, 216, 255]), {
      headers: { "Content-Type": "image/jpeg" },
    }),
  );
  vi.stubGlobal("fetch", fetch);
  expect(await obterFoto("outro", "eu", async () => false)).toBeNull();
  findUnique.mockResolvedValueOnce({ ...alvo, exibirFoto: false });
  expect(await obterFoto("eu", "eu", async () => true)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  expect(await obterFoto("outro", "eu", async () => true)).toMatchObject({
    type: "image/jpeg",
  });
  expect(fetch.mock.calls[0][0].href).toBe("https://fotos.example.test/rh");
});

const perfil = {
  exibirFoto: true,
  funcionarioId: "rh",
  tipoUsuario: "REGULAR",
  status: "ATIVO",
  funcionario: { cpf: "01234567890", updatedAt: new Date(1) },
};
const consultar = () => obterFoto("outro", "eu", async () => false);
const jpeg = (valor = 1) =>
  new Response(new Uint8Array([255, 216, 255, valor]), {
    headers: { "Content-Type": "image/jpeg" },
  });
function preparar(versao: number) {
  vi.stubEnv("FOTOS_RH_ORIGEM", "netlify");
  vi.stubEnv("FOTOS_RH_TOKEN", undefined);
  const alvo = {
    ...perfil,
    funcionario: { ...perfil.funcionario, updatedAt: new Date(versao) },
  };
  findUnique.mockResolvedValue(alvo);
  origem.mockReset().mockImplementation(async () => jpeg());

  return { alvo, origem };
}
it("consulta o CPF do vínculo com zero inicial e sem credenciais", async () => {
  const { origem } = preparar(1);
  expect(await consultar()).toMatchObject({ type: "image/jpeg" });
  expect(origem).toHaveBeenCalledWith(
    new URL("https://intranet-cifra.netlify.app/funcionarios/01234567890.jpeg"),
    expect.anything(),
  );
});

it("tenta jpeg, jpg e png no mesmo prazo e descarta HTML", async () => {
  const { origem } = preparar(2);
  origem
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response("<html>"))
    .mockResolvedValueOnce(
      new Response(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), {
        headers: { "Content-Type": "image/png" },
      }),
    );
  expect((await consultar())?.type).toBe("image/png");
  const chamadas = origem.mock.calls;
  expect(chamadas.map(([url]) => url.pathname)).toEqual(
    ["jpeg", "jpg", "png"].map((ext) => "/funcionarios/01234567890." + ext),
  );
  expect(new Set(chamadas.map(([, signal]) => signal)).size).toBe(1);
});
it("confere permissão, preferência e vínculo mesmo com imagem em memória", async () => {
  const { alvo, origem } = preparar(3);
  await consultar();
  for (const alteracao of [
    { status: "INATIVO" },
    { exibirFoto: false },
    { funcionarioId: null },
    { tipoUsuario: "ADMIN" },
    { funcionario: null },
    { funcionario: { cpf: "123" } },
  ]) {
    findUnique.mockResolvedValueOnce({ ...alvo, ...alteracao });
    expect(await consultar()).toBeNull();
  }
  await consultar();
  expect(origem).toHaveBeenCalledTimes(1);
  findUnique.mockResolvedValueOnce({ ...alvo, funcionarioId: "novo" });
  await consultar();
  expect(origem).toHaveBeenCalledTimes(2);
});
it("expira em uma hora, atualiza, remove e tenta novamente após ausência", async () => {
  vi.useFakeTimers();
  try {
    const { origem } = preparar(4);
    await consultar();
    vi.advanceTimersByTime(3599999);
    await consultar();
    expect(origem).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    origem
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(jpeg(2));
    expect((await consultar())?.bytes[3]).toBe(2);
    expect(origem.mock.calls[2][0].pathname).toBe(
      "/funcionarios/01234567890.jpg",
    );
    vi.advanceTimersByTime(3600000);
    origem.mockImplementation(async () => new Response(null, { status: 404 }));
    expect(await consultar()).toBeNull();
    origem.mockResolvedValueOnce(jpeg(3));
    expect((await consultar())?.bytes[3]).toBe(3);
  } finally {
    vi.useRealTimers();
  }
});
it("limita a memória a 32 MiB e preserva a imagem usada mais recentemente", async () => {
  const { origem, alvo } = preparar(8);
  const bytes = new Uint8Array(2 * 1024 * 1024);
  bytes.set([255, 216, 255]);
  origem.mockImplementation(
    async () =>
      new Response(bytes, { headers: { "Content-Type": "image/jpeg" } }),
  );
  async function carregar(indice: number) {
    findUnique.mockResolvedValueOnce({
      ...alvo,
      funcionarioId: "pessoa-" + indice,
    });
    expect((await consultar())?.bytes.length).toBe(bytes.length);
  }
  for (let i = 0; i < 16; i++) await carregar(i);
  await carregar(0);
  await carregar(16);
  await carregar(0);
  expect(origem).toHaveBeenCalledTimes(17);
  await carregar(1);
  expect(origem).toHaveBeenCalledTimes(18);
});
it("rejeita assinatura inválida e excesso de tamanho com e sem cabeçalho", async () => {
  const { origem } = preparar(5);
  origem
    .mockResolvedValueOnce(
      new Response("xxx", { headers: { "Content-Type": "image/jpeg" } }),
    )
    .mockResolvedValueOnce(
      new Response(jpeg().body, {
        headers: { "Content-Type": "image/jpeg", "Content-Length": "2097153" },
      }),
    )
    .mockResolvedValueOnce(
      new Response(
        new Uint8Array(2097153).fill(255).map((b, i) => (i === 1 ? 216 : b)),
        { headers: { "Content-Type": "image/jpeg" } },
      ),
    );
  expect(await consultar()).toBeNull();
  expect(origem).toHaveBeenCalledTimes(3);
});
it("interrompe falhas de rede, 429 e 5xx sem guardar erros", async () => {
  const { origem } = preparar(6);
  origem
    .mockRejectedValueOnce(new Error("rede"))
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  for (let i = 0; i < 3; i++) expect(await consultar()).toBeNull();
  expect(origem).toHaveBeenCalledTimes(3);
});
it("nunca escolhe o Netlify implicitamente", async () => {
  const { origem } = preparar(7);
  for (const modo of [undefined, "invalido"]) {
    vi.stubEnv("FOTOS_RH_ORIGEM", modo);
    expect(await consultar()).toBeNull();
  }
  expect(origem).not.toHaveBeenCalled();
});
