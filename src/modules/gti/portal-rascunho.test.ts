import { expect, it } from "vitest";
import { portalRascunhoSchema } from "./portal-rascunho";

const portal = { nome: "  Chamados  ", tipo: "LINKS_FORMULARIOS" };
const item = { nome: "Abrir", urlAcesso: "atalho interno" };

it("normaliza o rascunho mínimo e aceita endereços livres", () => {
  expect(
    portalRascunhoSchema.parse({ ...portal, imagem: " ", itens: [item] }),
  ).toMatchObject({
    nome: "Chamados",
    imagem: null,
    locais: [],
    itens: [item],
  });
  expect(portalRascunhoSchema.parse(portal).itens).toEqual([]);
});

it("indica cada campo exclusivo de BI ao mudar para links", () => {
  const result = portalRascunhoSchema.safeParse({
    ...portal,
    itens: [{ ...item, horario: "8h", urlBase: "rede" }],
  });
  expect(result.error?.issues.map((issue) => issue.path)).toEqual([
    ["itens", 0, "urlBase"],
    ["itens", 0, "horario"],
  ]);
});

it.each([
  { ativo: true },
  { perfis: [] },
  { itens: [item, { ...item, nome: " ABRIR " }] },
  { itens: [{ ...item, urlAcesso: " " }] },
  { locais: Array(2).fill({ uf: "PE", area: "COMERCIAL" }) },
])("recusa conteúdo inválido %j", (campos) => {
  expect(portalRascunhoSchema.safeParse({ ...portal, ...campos }).success).toBe(
    false,
  );
});
