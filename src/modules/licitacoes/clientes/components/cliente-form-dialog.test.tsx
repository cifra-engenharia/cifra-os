import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryProvider } from "@/core/query/query-provider";
import { ClienteFormDialog, type EditableCliente } from "./cliente-form-dialog";

vi.mock("../clientes.actions", () => ({
  createClienteAction: vi.fn(),
  updateClienteAction: vi.fn(),
}));
const fetcher = vi.fn();
const cnpjA = "11222333000181";
const cnpjB = "12ABC34501DE35";
const result = (
  cnpj = cnpjA,
  razaoSocial = "Razão consultada",
  situacaoCadastral = "ATIVA",
) => Response.json({ cnpj, razaoSocial, situacaoCadastral });
const cnpjInput = () => screen.getByRole("textbox", { name: "CNPJ" });
const nomeInput = () => screen.getByRole("textbox", { name: "Nome" });
function open(cliente: EditableCliente | null = null) {
  return render(
    <ClienteFormDialog
      cliente={cliente}
      onClose={vi.fn()}
      onSuccess={vi.fn()}
    />,
    { wrapper: QueryProvider },
  );
}
async function tick(ms = 500) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
beforeEach(() => {
  vi.useFakeTimers();
  fetcher.mockReset();
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("CNPJ no formulário de cliente", () => {
  it.each(["Ativa", "ATIVA", "INATIVA", "Baixada", "Suspensa"])(
    "mostra badge acessível para %s sem o aviso removido",
    async (situacao) => {
      fetcher.mockResolvedValue(result(cnpjA, "Razão consultada", situacao));
      open();
      fireEvent.change(cnpjInput(), { target: { value: cnpjA } });
      await tick();
      expect(screen.getByText(situacao)).toHaveClass(
        situacao.toUpperCase() === "ATIVA"
          ? "bg-success-soft"
          : "bg-danger-soft",
      );
      expect(
        screen.queryByText(/não comprova regularidade fiscal/),
      ).not.toBeInTheDocument();
    },
  );
  it("traduz falha de rede sem expor o erro bruto", async () => {
    fetcher.mockRejectedValue(new TypeError("Failed to fetch"));
    open();
    fireEvent.change(cnpjInput(), { target: { value: cnpjA } });
    await tick();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Consulta indisponível",
    );
    expect(screen.getByRole("status")).not.toHaveTextContent("Failed to fetch");
  });
  it("exige na criação, mascara, valida e consulta com debounce", async () => {
    fetcher.mockResolvedValue(result());
    open();
    expect(cnpjInput()).toBeRequired();
    fireEvent.change(cnpjInput(), { target: { value: "123" } });
    await tick();
    expect(fetcher).not.toHaveBeenCalled();
    expect(cnpjInput()).toBeInvalid();
    fireEvent.change(cnpjInput(), { target: { value: cnpjA } });
    expect(cnpjInput()).toHaveValue("11.222.333/0001-81");
    await tick(499);
    expect(fetcher).not.toHaveBeenCalled();
    await tick(1);
    expect(nomeInput()).toHaveValue("Razão consultada");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Situação cadastral na Receita: ATIVA",
    );
  });
  it("preserva nome manual durante consulta e permite usar razão explicitamente", async () => {
    let resolve!: (value: Response) => void;
    fetcher.mockImplementation(
      () =>
        new Promise<Response>((r) => {
          resolve = r;
        }),
    );
    open();
    fireEvent.change(cnpjInput(), { target: { value: cnpjA } });
    await tick();
    expect(screen.getByRole("status")).toHaveTextContent("Consultando");
    fireEvent.change(nomeInput(), { target: { value: "Nome manual" } });
    await act(async () => resolve(result()));
    expect(nomeInput()).toHaveValue("Nome manual");
    fireEvent.click(screen.getByRole("button", { name: "Usar razão social" }));
    expect(nomeInput()).toHaveValue("Razão consultada");
  });
  it("ignora respostas antigas ao trocar CNPJ, mesmo sem cancelamento do fetch", async () => {
    let oldResolve!: (value: Response) => void;
    fetcher
      .mockImplementationOnce(
        () =>
          new Promise<Response>((r) => {
            oldResolve = r;
          }),
      )
      .mockResolvedValueOnce(result(cnpjB, "Empresa nova"));
    open();
    fireEvent.change(cnpjInput(), { target: { value: cnpjA } });
    await tick();
    fireEvent.change(cnpjInput(), { target: { value: cnpjB } });
    await tick();
    await act(async () => oldResolve(result()));
    expect(nomeInput()).toHaveValue("Empresa nova");
    expect(screen.queryByText("Razão consultada")).not.toBeInTheDocument();
  });
  it("limpa nome automático ao apagar CNPJ, preservando alteração manual", async () => {
    fetcher.mockImplementation(() => Promise.resolve(result()));
    open();
    fireEvent.change(cnpjInput(), { target: { value: cnpjA } });
    await tick();
    fireEvent.change(cnpjInput(), { target: { value: "" } });
    expect(nomeInput()).toHaveValue("");
    expect(
      screen.queryByRole("button", { name: "Usar razão social" }),
    ).not.toBeInTheDocument();
    fireEvent.change(cnpjInput(), { target: { value: cnpjA } });
    await tick();
    fireEvent.change(nomeInput(), { target: { value: "Manual" } });
    fireEvent.change(cnpjInput(), { target: { value: "" } });
    expect(nomeInput()).toHaveValue("Manual");
  });
  it("consulta na reabertura da edição sem substituir nome salvo e permite remover CNPJ", async () => {
    fetcher.mockImplementation(() => Promise.resolve(result()));
    const saved = {
      id: crypto.randomUUID(),
      cnpj: cnpjA,
      nome: "Nome salvo",
      versao: 1,
    };
    const view = open(saved);
    await tick();
    expect(nomeInput()).toHaveValue(saved.nome);
    expect(cnpjInput()).not.toBeRequired();
    view.unmount();
    open(saved);
    await tick();
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(nomeInput()).toHaveValue(saved.nome);
    fireEvent.change(cnpjInput(), { target: { value: "" } });
    expect(cnpjInput()).toBeValid();
    expect(nomeInput()).toHaveValue(saved.nome);
  });
  it("informa falha e permite tentar novamente sem bloquear dados válidos", async () => {
    fetcher
      .mockResolvedValueOnce(
        Response.json({ mensagem: "Consulta indisponível" }, { status: 503 }),
      )
      .mockResolvedValueOnce(result(cnpjA, "Empresa", "BAIXADA"));
    open();
    fireEvent.change(nomeInput(), { target: { value: "Manual" } });
    fireEvent.change(cnpjInput(), { target: { value: cnpjA } });
    await tick();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Consulta indisponível",
    );
    expect(cnpjInput()).toBeValid();
    expect(screen.getByRole("button", { name: "Criar cliente" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await tick();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Situação cadastral na Receita: BAIXADA",
    );
    expect(nomeInput()).toHaveValue("Manual");
  });
});
