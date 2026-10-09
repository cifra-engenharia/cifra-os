import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("../contratos.actions", () => ({ updateContratoAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

import type { ContratoEditData } from "../contratos.queries";
import { ContratoEditContent } from "./contrato-edit-content";

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterAll(() => vi.unstubAllGlobals());
afterEach(cleanup);

const data: ContratoEditData = {
  contrato: {
    id: "contrato-id",
    codigo: "ct-001",
    nomeFantasia: "Operação Agreste",
    contrato: "Contrato Administrativo nº 001/2026",
    cliente: { id: "cliente-id", nome: "Compesa" },
    estado: { id: "estado-id", uf: "PE", nome: "Pernambuco" },
    gestor: { id: "gestor-id", nome: "Maria Gestora" },
    diretor: { id: "diretor-id", nome: "João Diretor" },
    situacao: "ATIVO",
    prazoExecDias: 334,
    prazoVigCont: 365,
    dtInicioCont: "2026-01-01T00:00:00.000Z",
    dtInicioVigCont: "2026-01-01T00:00:00.000Z",
    dtEncExec: "2026-11-30T00:00:00.000Z",
    dtEncVigCont: "2026-12-31T00:00:00.000Z",
    ativo: true,
    versao: 3,
    valorContratual: "125000.50",
    saldoEstimado: "80000.25",
    percExecutado: "36.5",

    reajusteDisp: false,
    adtRecomendado: true,
    tpGarantia: "Seguro garantia",
    valorGarantia: "10000.00",
    vigGarantia: "2027-01-31T00:00:00.000Z",
    obs: "Contrato prioritário.",
    vigencia: {
      diasRestantesVigencia: 120,
      statusVigencia: "REGULAR",
      semaforo: "VERDE",
    },
  },
  references: {
    estados: [{ id: "estado-id", uf: "PE", nome: "Pernambuco" }],
    clientes: [{ id: "cliente-id", nome: "Compesa" }],
    gestores: [{ id: "gestor-id", nome: "Maria Gestora" }],
    diretores: [{ id: "diretor-id", nome: "João Diretor" }],
  },
  canViewValues: true,
  canEditValues: true,
  capabilities: { editar: true, inativar: true, reativar: false },
};

describe("ContratoEditContent", () => {
  it("reutiliza o formulário-base, preenche os dados e permite editar o código", () => {
    const { container } = render(<ContratoEditContent {...data} />);

    expect(container.querySelector('[data-slot="contrato-form"]')).toHaveClass(
      "min-w-0",
      "overflow-x-clip",
    );
    expect(container.querySelector("form")).not.toHaveClass("overflow-y-auto");
    expect(
      screen.getByRole("button", { name: "Salvar alterações" }).parentElement,
    ).toHaveClass("flex-wrap");
    expect(screen.getByLabelText("Código")).toHaveValue("ct-001");
    expect(screen.getByLabelText("Código")).toBeEnabled();
    expect(screen.getByLabelText("Nome fantasia")).toHaveValue(
      "Operação Agreste",
    );
    expect(screen.getByRole("combobox", { name: "Cliente" })).toHaveTextContent(
      "Compesa",
    );
    expect(screen.getByRole("combobox", { name: "Estado" })).toHaveTextContent(
      "PE — Pernambuco",
    );
    expect(screen.getByRole("combobox", { name: "Gestor" })).toHaveTextContent(
      "Maria Gestora",
    );
    expect(screen.getByRole("combobox", { name: "Diretor" })).toHaveTextContent(
      "João Diretor",
    );
    expect(
      screen.getByRole("combobox", { name: "Situação" }),
    ).toHaveTextContent("Ativo");
    expect(screen.queryByRole("combobox", { name: "Renovável" })).toBeNull();
    expect(
      screen.getByRole("combobox", { name: "Reajuste disponível" }),
    ).toHaveTextContent("Não");
    expect(
      screen.getByRole("combobox", { name: "Aditivo recomendado" }),
    ).toHaveTextContent("Sim");
    expect(
      container.querySelector('input[name="dtInicioCont"]'),
    ).toHaveAttribute("name", "dtInicioCont");
    expect(screen.getByDisplayValue("2026-11-30")).toHaveAttribute(
      "name",
      "dtEncExec",
    );
    expect(screen.getByDisplayValue("2026-12-31")).toHaveAttribute(
      "name",
      "dtEncVigCont",
    );
    expect(screen.getByDisplayValue("2027-01-31")).toHaveAttribute(
      "name",
      "vigGarantia",
    );
    expect(screen.getByLabelText("Observações")).toHaveValue(
      "Contrato prioritário.",
    );
    expect(screen.getByLabelText("Valor contratual")).toHaveValue(
      "R$ 125.000,50",
    );
    expect(screen.getByLabelText("Saldo estimado")).toHaveValue("R$ 80.000,25");
    expect(screen.getByLabelText("Percentual executado")).toHaveValue(36.5);
    expect(screen.getByLabelText("Tipo de garantia")).toHaveValue(
      "Seguro garantia",
    );
    expect(screen.getByLabelText("Valor da garantia")).toHaveValue(
      "R$ 10.000,00",
    );
    expect(
      container.querySelector<HTMLInputElement>(
        'input[name="valorContratual"]',
      ),
    ).toHaveValue("125000.50");
    expect(screen.queryByLabelText("Nível de alerta")).not.toBeInTheDocument();
    expect(container.querySelector('input[type="date"]')).toBeNull();
    expect(
      screen.getByRole("button", { name: "Salvar alterações" }),
    ).toHaveClass("cursor-pointer", "disabled:cursor-not-allowed");
  });

  it("permite preenchimento parcial sem marcadores obrigatórios", () => {
    render(<ContratoEditContent {...data} />);

    expect(
      screen.queryByText("Campos marcados com * são obrigatórios."),
    ).not.toBeInTheDocument();
    for (const label of [
      "Nome fantasia",
      "Objeto",
      "Cliente",
      "Estado",
      "Situação",
      "Gestor",
      "Diretor",
      "Data Início da Execução",
      "Encerramento da execução",
      "Encerramento da vigência",
      "Valor contratual",
    ]) {
      expect(screen.getByText(label).parentElement).not.toHaveTextContent("*");
    }
  });

  it("preserva a proteção dos campos financeiros", () => {
    const { rerender } = render(
      <ContratoEditContent {...data} canEditValues={false} />,
    );

    for (const label of [
      "Valor contratual",
      "Saldo estimado",
      "Percentual executado",
      "Valor da garantia",
    ]) {
      expect(screen.getByLabelText(label)).toBeDisabled();
    }

    rerender(
      <ContratoEditContent
        {...data}
        canViewValues={false}
        canEditValues={false}
      />,
    );
    expect(
      screen.getByText(
        "Você não possui permissão para visualizar valores financeiros.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Valor contratual")).toBeNull();
    expect(screen.queryByText("125000.50")).toBeNull();
  });
});
