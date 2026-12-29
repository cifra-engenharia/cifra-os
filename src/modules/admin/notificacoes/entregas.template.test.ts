import { describe, expect, it } from "vitest";
import { renderEmailInstitucional, CIFRA_LOGO_CID } from "./entregas.template";

const input = {
  titulo: "Recuperação do acesso do Admin realizada",
  conteudo:
    "A recuperação do seu acesso de Admin foi realizada. Caso não reconheça esta operação, solicite avaliação administrativa.",
  appUrl: "https://cifra.example.test",
};
const parse = (html: string) =>
  new DOMParser().parseFromString(html, "text/html");

describe("template institucional de e-mail", () => {
  it("direciona ao cadastro correto e escapa o nome informado", () => {
    const cadastroUsuarioId = "44444444-4444-4444-8444-444444444444";
    const doc = parse(
      renderEmailInstitucional({
        ...input,
        cadastroUsuarioId,
        conteudo: "Cadastro confirmado. Ana <script>teste</script>",
      }),
    );
    expect(doc.querySelector("script")).toBeNull();
    expect(doc.querySelector("a")?.href).toBe(
      `${input.appUrl}/gti/usuarios/${cadastroUsuarioId}/perfis`,
    );
    expect(doc.querySelector("a")?.textContent).toBe("Gerenciar permissões");
  });
  it("apresenta a marca, o título congelado, o conteúdo e o acesso ao sistema", () => {
    const doc = parse(renderEmailInstitucional(input));
    expect(doc.documentElement.lang).toBe("pt-BR");
    expect(doc.querySelector("h1")?.textContent).toBe(input.titulo);
    expect(doc.body.textContent).toContain("CIFRA OS");
    expect(doc.body.textContent).toContain(
      "A recuperação do seu acesso de Admin foi realizada.",
    );
    expect(doc.body.textContent).toContain(
      "Caso não reconheça esta operação, solicite avaliação administrativa.",
    );
    expect(doc.querySelector("a")?.href).toBe(`${input.appUrl}/`);
    expect(doc.querySelector("a")?.textContent).toBe("Acessar o CIFRA OS");
    expect(doc.querySelector("img")?.getAttribute("src")).toBe(
      `cid:${CIFRA_LOGO_CID}`,
    );
    expect(doc.body.textContent).toContain("Envio automático do CIFRA OS.");
  });
  it("exibe HTML recebido como texto e impede injeção de tags/atributos", () => {
    const titulo =
      '<img src="https://malicioso.example" onerror="alert(1)"> & "Título"';
    const conteudo =
      "<script>alert('segredo')</script> & texto. <a href='javascript:alert(1)'>orientação</a>";
    const doc = parse(renderEmailInstitucional({ ...input, titulo, conteudo }));
    expect(doc.querySelector("h1")?.textContent).toBe(titulo);
    expect(doc.body.textContent).toContain(
      "<script>alert('segredo')</script> & texto.",
    );
    expect(doc.body.textContent).toContain(
      "<a href='javascript:alert(1)'>orientação</a>",
    );
    expect(doc.querySelectorAll("script, iframe, object, embed")).toHaveLength(
      0,
    );
    expect(doc.querySelectorAll("img")).toHaveLength(1);
    expect(doc.querySelectorAll("a")).toHaveLength(1);
    for (const node of doc.querySelectorAll("*")) {
      expect(
        [...node.attributes].some((attr) => /^on|^srcdoc$/i.test(attr.name)),
      ).toBe(false);
    }
  });
  it.each([
    "javascript:alert(1)",
    "data:text/html,teste",
    "ftp://example.test",
    "/relativo",
    "",
    "https://user:password@example.test",
  ])("recusa URL de acesso inválida sem reproduzir o valor: %s", (appUrl) => {
    expect(() => renderEmailInstitucional({ ...input, appUrl })).toThrow(
      "URL do CIFRA OS inválida.",
    );
  });
  it("preserva quebras de linha e conteúdo sem orientação adicional", () => {
    const doc = parse(
      renderEmailInstitucional({
        ...input,
        conteudo: "Primeira linha\nSegunda linha & revisão",
      }),
    );
    expect(doc.querySelector("br")).not.toBeNull();
    expect(doc.body.textContent).toContain("Segunda linha & revisão");
    expect(doc.querySelector("[data-email-orientacao]")).toBeNull();
  });
  it("usa somente logo incorporado e um link definido pelo servidor", () => {
    const doc = parse(renderEmailInstitucional(input));
    expect(
      [...doc.querySelectorAll("[src]")].every((node) =>
        node.getAttribute("src")?.startsWith("cid:"),
      ),
    ).toBe(true);
    expect(doc.querySelectorAll("a")).toHaveLength(1);
    expect(doc.querySelectorAll("form, input, video")).toHaveLength(0);
  });
});
