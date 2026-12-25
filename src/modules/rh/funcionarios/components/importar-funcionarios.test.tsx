import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { QueryProvider } from "@/core/query/query-provider";
import { ImportarFuncionarios } from "./importar-funcionarios";
import { resumir } from "./revisao-importacao";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("separa linhas válidas de alterações que precisam ser gravadas", () => {
  const linha = { numero: 2, nome: "Ana", codigo: "01", mensagem: "" };
  const resumo = resumir([
    { ...linha, acao: "Atualização" },
    { ...linha, numero: 3, acao: "Desligamento" },
    { ...linha, numero: 4, acao: "Sem alteração" },
    { ...linha, numero: 5, acao: "Erro" },
  ]);
  expect(resumo).toMatchObject({
    total: 4,
    quantidade: 2,
    erros: 1,
    percentual: "75%",
  });
  expect(resumir([{ ...linha, acao: "Sem alteração" }]).quantidade).toBe(0);
});

it("revisa o lote, filtra erros e só grava após confirmação explícita", async () => {
  const linhas = [
    {
      numero: 2,
      acao: "Admissão",
      nome: "Ana",
      codigo: "01",
      mensagem: "Vínculo ativo",
    },
    {
      numero: 3,
      acao: "Erro",
      nome: "Bia",
      codigo: "02",
      mensagem: "CPF — valor inválido ou ausente",
      celula: { campo: "CPF", valor: "111.111.111-11" },
    },
    {
      numero: 4,
      acao: "Erro",
      nome: "Cláudia",
      codigo: "03",
      mensagem: "CPF — valor inválido ou ausente",
      celula: { campo: "CPF", valor: "" },
    },
    {
      numero: 5,
      acao: "Erro",
      nome: "Davi",
      codigo: "04",
      mensagem: "Código — divergente ou já utilizado",
    },
    {
      numero: 6,
      acao: "Sem alteração",
      nome: "Eva",
      codigo: "05",
      mensagem: "",
    },
  ];
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ linhas: linhas.slice(1) }))
    .mockResolvedValueOnce(
      Response.json({
        linhas: [
          {
            ...linhas[0],
            acao: "Erro",
            mensagem: "Prazo de experiência — use de 0 a 365 dias",
            celula: { campo: "Prazo de experiência", valor: "400" },
          },
          ...linhas.slice(1),
        ],
      }),
    )
    .mockResolvedValueOnce(Response.json({ linhas, token: "previa-assinada" }))
    .mockResolvedValueOnce(Response.json({ linhas, lote: "lote" }));
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  render(
    <QueryProvider>
      <ImportarFuncionarios />
    </QueryProvider>,
  );
  const click = async (name: string) =>
    fireEvent.click(
      await screen.findByRole("button", { name }, { timeout: 10000 }),
    );
  await click("Importar funcionários");
  const file = new File(["dados"], "rh.csv");
  expect(screen.queryByRole("checkbox")).toBeNull();
  fireEvent.change(await screen.findByLabelText("Planilha de funcionários"), {
    target: { files: [file] },
  });
  await click("Ver prévia");
  expect(await screen.findByText("Erros por motivo")).toBeVisible();
  expect(screen.queryByRole("checkbox")).toBeNull();
  await click("Outro arquivo");
  fireEvent.change(await screen.findByLabelText("Planilha de funcionários"), {
    target: { files: [file] },
  });
  await click("Ver prévia");
  expect(await screen.findByText("Erros por motivo")).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
  const opcao = screen.getByRole("checkbox", {
    name: /Ignorar prazo de experiência/,
  });
  expect(opcao).not.toBeChecked();
  fireEvent.click(opcao);
  await screen.findByRole("button", { name: "Importar 1" });
  expect(opcao).toBeChecked();
  const importar = screen.getByRole("button", { name: "Importar 1" });
  const parcial = screen.getByRole("checkbox", {
    name: /Importar apenas as linhas válidas/,
  });
  expect(parcial).not.toBeChecked();
  expect(importar).toBeDisabled();
  fireEvent.click(parcial);
  expect(importar).toBeEnabled();
  fireEvent.click(parcial);
  expect(importar).toBeDisabled();
  expect(fetch.mock.calls[2][1].headers).toMatchObject({
    "X-Importacao": "previa",
    "X-Ignorar-Prazo-Experiencia": "1",
  });
  expect(fetch.mock.calls[2][1].headers).not.toHaveProperty("X-Previa");
  expect(screen.queryByText("Vínculo ativo")).toBeNull();
  expect(screen.getByText("CPF inválido")).toBeVisible();
  expect(screen.getByText("111.111.111-11")).toBeVisible();
  expect(screen.getByText("Em branco")).toBeVisible();
  expect(screen.getByText("Linha 3")).toBeVisible();
  expect(screen.getByText("Linha 4")).toBeVisible();
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "claudia" },
  });
  expect(screen.queryByText("Linha 3")).toBeNull();
  expect(screen.getByText("Linha 4")).toBeVisible();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "04" } });
  expect(screen.getByText("Davi")).toBeVisible();
  await click("Todas 5");
  expect(screen.getByText("Vínculo ativo")).toBeVisible();
  await click("Erros 3");
  fireEvent.click(parcial);
  await click("Importar 1");
  expect(await screen.findByText("Resultado da importação")).toBeVisible();
  expect(screen.getByText("1 linha importada")).toBeVisible();
  expect(fetch.mock.calls[3][1]).toMatchObject({
    method: "POST",
    body: file,
    headers: {
      "X-Previa": "previa-assinada",
      "X-Importacao": "confirmar",
      "X-Ignorar-Prazo-Experiencia": "1",
    },
  });
  await click("Revisar erros");
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.getByText("111.111.111-11")).toBeVisible();
  expect(screen.getByText("Erros por motivo")).toBeVisible();
  expect(screen.queryByText("Importar 1")).toBeNull();
  await click("Voltar ao resultado");
  await click("Concluir");
  expect(fetch).toHaveBeenCalledTimes(4);
  fetch.mockResolvedValueOnce(
    Response.json({ linhas: [linhas[0]], token: "sem-erros" }),
  );
  await click("Importar funcionários");
  fireEvent.change(await screen.findByLabelText("Planilha de funcionários"), {
    target: { files: [file] },
  });
  await click("Ver prévia");
  expect(
    await screen.findByRole("button", { name: "Importar 1" }),
  ).toBeEnabled();
  expect(screen.queryByRole("checkbox")).toBeNull();
});
