import { describe, expect, it, vi } from "vitest";
import { enderecoWeb } from "./catalogo-endereco";

describe("endereço exibido no catálogo de portais", () => {
  it("abre endereços HTTP e HTTPS", () => {
    expect(enderecoWeb("https://example.test/portal")).toBe(
      "https://example.test/portal",
    );
    expect(enderecoWeb("http://example.test")).toBe("http://example.test/");
  });

  it("valida endereços mesmo sem o método estático URL.parse", () => {
    const URLCompativel = class extends URL {};
    Object.defineProperty(URLCompativel, "parse", { value: undefined });
    vi.stubGlobal("URL", URLCompativel);

    try {
      expect(enderecoWeb("https://example.test/portal.png")).toBe(
        "https://example.test/portal.png",
      );
      expect(enderecoWeb("https://")).toBeNull();
      expect(enderecoWeb("mailto:contato@example.test")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([null, "Base interna", "//example.test", "data:text/html,conteúdo"])(
    "mantém %s sem link",
    (endereco) => {
      expect(enderecoWeb(endereco)).toBeNull();
    },
  );
});
