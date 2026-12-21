import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { Editor } from "./editor";
import type { Dados, Evento } from "./service";

afterEach(cleanup);
const dados: Dados = {
  eventos: [],
  usuarios: [],
  setores: [],
  grants: [],
  aniversarios: true,
  google: null,
};
const evento: Evento = {
  titulo: "Planejamento",
  categoria: "Reunião",
  descricao: "",
  inicio: "2026-12-22T09:00",
  fim: "2026-12-22T10:00",
  diaInteiro: false,
  local: "",
  link: "",
  todos: true,
  ufs: [],
  pessoas: [],
  setores: [],
  detalhes: true,
  id: "original",
  versao: 1,
  autor: "Ana",
  proprio: true,
  destinado: true,
  selecionado: false,
  sincronizado: false,
  cancelado: false,
};
const props = {
  data: dados,
  dia: "2026-12-22",
  close: vi.fn(),
  busy: false,
  erro: "",
};
it("mantém a versão aberta mesmo quando o calendário é atualizado no fundo", async () => {
  const salvar = vi.fn();
  const { rerender } = render(
    <Editor {...props} evento={evento} salvar={salvar} />,
  );
  const botao = await screen.findByRole("button", {
    name: "Salvar alterações",
  });
  rerender(
    <Editor {...props} evento={{ ...evento, versao: 2 }} salvar={salvar} />,
  );
  fireEvent.click(botao);
  expect(salvar).toHaveBeenCalledWith(
    expect.objectContaining({
      id: "original",
      acao: "editar",
      versao: 1,
      avisar: false,
    }),
  );
});
it("desmarca detalhes pessoais ao mudar o público e impede seleção vazia", async () => {
  const salvar = vi.fn();
  render(<Editor {...props} salvar={salvar} />);
  const opcao = await screen.findByRole("radio", {
    name: "Público específico",
  });
  fireEvent.click(opcao);
  expect(
    screen.getByRole("checkbox", { name: "Enviar detalhes ao Google Agenda" }),
  ).not.toBeChecked();
  fireEvent.change(screen.getByLabelText(/Título/), {
    target: { value: "Planejamento" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Publicar evento" }));
  expect(salvar).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent("Selecione um público");
});

it("conta uma única vez quem atende a três critérios na prévia", () => {
  const pessoa = { id: "p1", nome: "Pessoa de teste", uf: "PE", setorId: "s1" };
  render(
    <Editor
      {...props}
      evento={{
        ...evento,
        todos: false,
        pessoas: [pessoa.id],
        setores: [pessoa.setorId],
        ufs: ["PE"],
      }}
      data={{
        ...dados,
        usuarios: [pessoa, { ...pessoa, id: "p2", uf: "AL", setorId: null }],
        setores: [{ id: pessoa.setorId, nome: "Setor de teste" }],
      }}
      salvar={vi.fn()}
    />,
  );
  expect(screen.getByText("1 destinatário")).toBeVisible();
  fireEvent.click(screen.getByText("Ver destinatários"));
  expect(screen.getByText("PE · Setor de teste")).toBeVisible();
});
