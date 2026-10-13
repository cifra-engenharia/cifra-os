import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("../contratos.actions", () => ({
  inactivateContratoAction: vi.fn(),
  reactivateContratoAction: vi.fn(),
}));
import { ContratoDetailContent } from "./contrato-detail-content";
import type { ContratoDetailData } from "../contratos.queries";

afterEach(cleanup);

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
    prazoExecDias: 334,
    prazoVigCont: 365,
    dtInicioCont: "2026-01-01T00:00:00.000Z",
    dtInicioVigCont: "2026-01-01T00:00:00.000Z",
    dtEncExec: "2026-11-30T00:00:00.000Z",
    dtEncVigCont: "2026-12-31T00:00:00.000Z",
    reajusteDisp: false,
    adtRecomendado: null,
    valorContratual: null,
    saldoEstimado: null,
    percExecutado: null,
    garantias: [
      {
        id: "garantia",
        posicao: 0,
        tpGarantia: null,
        valorGarantia: null,
        vigGarantia: null,
      },
    ],
    obs: null,
    ativo: true,
    versao: 1,
    vigencia: {
      diasRestantesVigencia: 128,
      statusVigencia: "REGULAR",
      semaforo: "VERDE",
    },
  },
  canViewValues: false,
  capabilities: { editar: true, inativar: false, reativar: false },
};

describe("ContratoDetailContent", () => {
  it("apresenta contrato incompleto sem dados fictícios ou semáforo", () => {
    render(
      <ContratoDetailContent
        {...data}
        canViewValues
        contrato={{
          ...data.contrato,
          nomeFantasia: null,
          codigo: null,
          contrato: null,
          cliente: null,
          estado: null,
          gestor: null,
          diretor: null,
          dtInicioCont: null,
          dtInicioVigCont: null,
          dtEncExec: null,
          dtEncVigCont: null,
          vigencia: null,
          prazoExecDias: null,
          prazoVigCont: null,
        }}
      />,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Contrato sem identificação — id",
    );
    expect(screen.getByText("Vigência não informada")).toBeInTheDocument();
    expect(screen.getAllByText("Não informado").length).toBeGreaterThan(10);
    expect(screen.queryByText("Renovável")).toBeNull();
  });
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
      "Garantias",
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
