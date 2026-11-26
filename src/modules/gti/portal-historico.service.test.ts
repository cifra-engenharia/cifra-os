import { expect, it } from "vitest";
import {
  detalharEvento,
  nomeNoHistorico,
  paginaHistorico,
} from "./portal-historico.service";

it("normaliza a página e rejeita parâmetros ambíguos ou fora da faixa segura", () => {
  for (const entrada of [
    undefined,
    ["2", "3"],
    "0",
    "-1",
    "2.5",
    "2e2",
    "9007199254740992",
  ])
    expect(paginaHistorico(entrada)).toBe(1);
  expect(paginaHistorico("2")).toBe(2);
});

it("projeta mudanças conhecidas sem revelar endereços, contatos ou campos extras", () => {
  const id = crypto.randomUUID();
  const antes = {
    id,
    nome: "Painel",
    posicao: 1,
    urlAcesso: "https://interno.test/a",
  };
  const evento = detalharEvento(
    {
      acao: "ATUALIZAR",
      camposAlterados: ["itens", "descricaoCurta", "imagem", "email"],
      dadosAnteriores: { itens: [antes], descricaoCurta: "anterior" },
      dadosNovos: {
        itens: [
          {
            ...antes,
            posicao: 2,
            urlAcesso: "https://interno.test/b",
            email: "contato@example.test",
          },
        ],
        descricaoCurta: "https://interno.test/privado",
        imagem: "https://interno.test/imagem",
        email: "contato@example.test",
      },
    },
    new Map(),
  );
  expect(evento.titulo).toBe("Conteúdo atualizado");
  expect(evento.mudancas).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ campo: "Descrição curta" }),
      expect.objectContaining({
        campo: "Painel",
        depois: expect.stringContaining("posição 2"),
      }),
    ]),
  );
  expect(JSON.stringify(evento)).not.toMatch(/interno\.test|example\.test/);
});

it("mostra o perfil revogado pelo nome e mantém o identificador quando ele não existe mais", () => {
  const perfil = crypto.randomUUID();
  const removido = crypto.randomUUID();
  expect(
    detalharEvento(
      {
        acao: "ATUALIZAR",
        camposAlterados: ["perfis"],
        dadosAnteriores: { perfisRemovidos: [perfil, removido] },
        dadosNovos: { locais: [{ uf: "PE", area: "OPERACIONAL" }] },
      },
      new Map([[perfil, "Consulta"]]),
    ),
  ).toEqual({
    titulo: "Acessos atualizados",
    revisaoAcessos: true,
    mudancas: [
      { campo: "Perfis revogados", antes: "Consulta, " + removido },
      { campo: "Locais na operação", depois: "Pernambuco · Operacional" },
    ],
  });
});

it.each([
  "https:intranet/relatorios",
  "http:/127.0.0.1:3001/relatorios",
  "10.1.0.12:7878/relatorios",
  "https://painel.interno/relatorios",
])("oculta endereços colados em um nome", (endereco) => {
  expect(nomeNoHistorico("Painel " + endereco)).toBe("Painel [oculto]");
});
