import { describe, expect, it } from "vitest";

import {
  AUDIT_FINANCIAL_REDACTION,
  redactAuditFinancialValues,
} from "./auditoria.redaction";

describe("redaction financeira da Auditoria de Licitações", () => {
  it("remove valores protegidos em objetos e arrays aninhados sem perder contexto", () => {
    expect(
      redactAuditFinancialValues({
        codigo: "ct-001",
        valorContratual: "125000.50",
        diff: {
          saldo_estimado: { anterior: "900", posterior: "800" },
          itens: [
            { percExecutado: 20 },
            { valorGarantia: null },
            { campo: "valorContratual", anterior: "100", posterior: "200" },
          ],
        },
      }),
    ).toEqual({
      codigo: "ct-001",
      valorContratual: AUDIT_FINANCIAL_REDACTION,
      diff: {
        saldo_estimado: AUDIT_FINANCIAL_REDACTION,
        itens: [
          { percExecutado: AUDIT_FINANCIAL_REDACTION },
          { valorGarantia: AUDIT_FINANCIAL_REDACTION },
          {
            campo: "valorContratual",
            anterior: AUDIT_FINANCIAL_REDACTION,
            posterior: AUDIT_FINANCIAL_REDACTION,
          },
        ],
      },
    });
  });

  it("preserva integralmente payloads quando a leitura financeira foi autorizada", () => {
    const payload = { valorContratual: "10.00", nomeFantasia: "Operação" };
    expect(redactAuditFinancialValues(payload, true)).toEqual(payload);
  });
});
