import { describe, expect, it } from "vitest";

import {
  CONTRATO_CSV_HEADERS,
  csvFilename,
  serializeContratosCsv,
} from "./contratos.csv";

describe("serializeContratosCsv", () => {
  it("exporta incompleto com identificação alternativa e sem vigência fictícia", () => {
    const csv = serializeContratosCsv([
      {
        id: "id",
        codigo: null,
        nomeFantasia: null,
        contrato: null,
        cliente: null,
        estado: null,
        gestor: null,
        diretor: null,
        situacao: "ATIVO",
        dtInicioCont: null,
        dtInicioVigCont: null,
        dtEncExec: null,
        dtEncVigCont: null,
        reajusteDisp: null,
        adtRecomendado: null,
        valorContratual: null,
        saldoEstimado: null,
        percExecutado: null,
        garantias: [],
        obs: null,
        ativo: true,
        versao: 1,
        vigencia: null,
      },
    ]);
    expect(csv).toContain("Contrato sem identificação — id");
    expect(csv).toContain("Vigência não informada");
    expect(csv).not.toContain("Renovável");
    const row = csv.split("\r\n")[1].split(";");
    expect(row).toHaveLength(CONTRATO_CSV_HEADERS.length);
    expect(row[CONTRATO_CSV_HEADERS.indexOf("Valor Contratual (R$)")]).toBe(
      "Não informado",
    );
  });
  it("preserva a ordem solicitada e serializa valores para o Excel brasileiro", () => {
    const csv = serializeContratosCsv([
      {
        id: "contrato-id",
        codigo: "ct-001",
        nomeFantasia: "Operação Agreste",
        contrato: "Contrato Administrativo nº 001/2026",
        cliente: { id: "cliente-id", nome: "Compesa" },
        estado: { id: "estado-id", uf: "PE", nome: "Pernambuco" },
        gestor: { id: "gestor-id", nome: "Maria Gestora" },
        diretor: { id: "diretor-id", nome: "João Diretor" },
        situacao: "ATIVO",
        dtInicioCont: new Date("2026-01-01T00:00:00.000Z"),
        dtInicioVigCont: new Date("2026-01-01T00:00:00.000Z"),
        dtEncExec: new Date("2026-01-31T00:00:00.000Z"),
        dtEncVigCont: new Date("2026-12-31T00:00:00.000Z"),
        reajusteDisp: false,
        adtRecomendado: null,
        valorContratual: { toString: () => "125000.5" },
        saldoEstimado: { toString: () => "9999999999999999.99" },
        percExecutado: { toString: () => "12.5" },
        garantias: [
          {
            id: "22222222-2222-4222-8222-222222222222",
            posicao: 0,
            tpGarantia: "Seguro garantia",
            valorGarantia: { toString: () => "500" },
            vigGarantia: new Date("2027-01-31T00:00:00.000Z"),
          },
        ],
        obs: 'Pendência; incluir "documento"\nna revisão',
        ativo: true,
        versao: 1,
        vigencia: {
          diasRestantesVigencia: 128,
          statusVigencia: "REGULAR",
          semaforo: "VERDE",
        },
      } as never,
    ]);

    const [header, row] = csv.split("\r\n");
    expect(header).toBe(CONTRATO_CSV_HEADERS.join(";"));
    expect(row).toContain(
      'ct-001;PE;Operação Agreste;Contrato Administrativo nº 001/2026;Maria Gestora;João Diretor;Compesa;01/01/2026;31/01/2026;01/01/2026;31/12/2026;31;365;128;Regular;Verde;Não;Não informado;125.000,50;9.999.999.999.999.999,99;12,50%;Seguro garantia;500,00;31/01/2027;"Pendência; incluir ""documento""',
    );
    expect(csv).toContain('"Pendência; incluir ""documento""\r\nna revisão"');
  });

  it("usa a data civil de São Paulo no nome do arquivo", () => {
    expect(csvFilename(new Date("2026-01-01T02:00:00.000Z"))).toBe(
      "contratos-2025-12-31.csv",
    );
  });
});
