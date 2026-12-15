import { it, vi, expect, afterEach } from "vitest";
import { obterFoto } from "./foto.server";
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
  const fetch = vi
    .fn()
    .mockResolvedValue(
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
