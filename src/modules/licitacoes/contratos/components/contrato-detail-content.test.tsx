import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
vi.mock("../contratos.actions", () => ({
  inactivateContratoAction: vi.fn(),
  reactivateContratoAction: vi.fn(),
}));
import { ContratoDetailContent } from "./contrato-detail-content";
import type { ContratoDetailData } from "../contratos.queries";

const data: ContratoDetailData = {
  contrato: {
    id: "id",
    codigo: "CT-001",
    nomeFantasia: "Operação Agreste",
    contrato: "Contrato 001/2026",
    cliente: { id: "cliente", nome: "Compesa" },
    estado: { id: "estado", uf: "PE", nome: "Pernambuco" },
    gestor: { id: "gestor", nome: "Gestora" },
    diretor: { id: "diretor", nome: "Diretora" },
    situacao: "ATIVO",
    dtInicioCont: "2026-01-01T00:00:00.000Z",
    dtEncExec: "2026-11-30T00:00:00.000Z",
    dtEncVigCont: "2026-12-31T00:00:00.000Z",
    renovavel: true,
    reajusteDisp: false,
    adtRecomendado: null,
    valorContratual: null,
    saldoEstimado: null,
    percExecutado: null,
    tpGarantia: null,
    valorGarantia: null,
    vigGarantia: null,
    nvAlerta: null,
    obs: null,
    ativo: true,
    versao: 1,
    vigencia: {
      diasRestantesVigencia: 128,
      statusVigencia: "REGULAR",
      semaforo: "VERDE",
    },
  },
  vigenciaConfiguration: { status: "VALIDA", problemas: [] },
  canViewValues: false,
  capabilities: { editar: true, inativar: false, reativar: false },
};

describe("ContratoDetailContent", () => {
  it("destaca nome fantasia, organiza seções, mascara valores e mostra somente ações autorizadas", () => {
    render(<ContratoDetailContent {...data} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Operação Agreste" }),
    ).toBeInTheDocument();
    for (const section of [
      "Identificação",
      "Responsáveis",
      "Prazos e vigência",
      "Informações financeiras",
      "Garantia",
      "Outras informações",
    ])
      expect(
        screen.getByRole("heading", { name: section }),
      ).toBeInTheDocument();
    expect(
      screen.getAllByText(
        /Você não possui permissão para visualizar valores contratuais/,
      ),
    ).toHaveLength(4);
    expect(screen.getByLabelText("Ações autorizadas")).toHaveTextContent(
      "Editar",
    );
    expect(screen.queryByText("Inativar")).not.toBeInTheDocument();
  });
});
