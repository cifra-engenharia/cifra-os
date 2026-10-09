import { afterEach, describe, expect, it, vi } from "vitest";
import { consultCnpj } from "./cnpj.service";

const payload = {
  taxId: "11222333000181",
  company: { name: "Companhia", members: [{ name: "Não expor" }] },
  status: { id: 2, text: "Ativa" },
  qsa: [{ nome: "Não expor" }],
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("consulta CNPJá", () => {
  it("preserva CNPJ alfanumérico e situação não ativa", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      Response.json({
        ...payload,
        taxId: "12ABC34501DE35",
        status: { id: 8, text: "Baixada" },
      }),
    );
    vi.stubGlobal("fetch", fetcher);
    await expect(consultCnpj("12.abc.345/01de-35")).resolves.toEqual({
      cnpj: "12ABC34501DE35",
      razaoSocial: "Companhia",
      situacaoCadastral: "Baixada",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://open.cnpja.com/office/12ABC34501DE35",
      expect.any(Object),
    );
  });
  it("usa URL fixa e devolve somente a projeção validada", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(payload));
    vi.stubGlobal("fetch", fetcher);
    await expect(consultCnpj("11.222.333/0001-81")).resolves.toEqual({
      cnpj: payload.taxId,
      razaoSocial: "Companhia",
      situacaoCadastral: "Ativa",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://open.cnpja.com/office/11222333000181",
      expect.objectContaining({
        cache: "no-store",
        redirect: "error",
        signal: expect.any(AbortSignal),
      }),
    );
  });
  it("rejeita entrada inválida antes do provedor", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    await expect(consultCnpj("../../evil")).rejects.toMatchObject({
      code: "INVALIDO",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([400, 403, 404, 429, 500])(
    "trata status %s com mensagem própria",
    async (status) => {
      vi.stubGlobal(
        "fetch",
        vi
          .fn()
          .mockResolvedValue(new Response("detalhes internos", { status })),
      );
      await expect(consultCnpj(payload.taxId)).rejects.toMatchObject({
        code: status === 404 ? "NAO_ENCONTRADO" : "INDISPONIVEL",
      });
    },
  );
  it.each([
    {},
    { ...payload, taxId: "12ABC34501DE35" },
    { ...payload, company: { name: "" } },
    { ...payload, status: { text: null } },
  ])("rejeita resposta inválida", async (body) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(body)));
    await expect(consultCnpj(payload.taxId)).rejects.toMatchObject({
      code: "INDISPONIVEL",
    });
  });
  it("trata falha de rede", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("segredo")));
    await expect(consultCnpj(payload.taxId)).rejects.toMatchObject({
      code: "INDISPONIVEL",
    });
  });
  it("cancela após 8 segundos", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url, init) =>
          new Promise((_resolve, reject) =>
            init.signal.addEventListener("abort", () =>
              reject(new Error("timeout")),
            ),
          ),
      ),
    );
    const result = expect(consultCnpj(payload.taxId)).rejects.toMatchObject({
      code: "INDISPONIVEL",
    });
    await vi.advanceTimersByTimeAsync(8_000);
    await result;
  });
});
