import { describe, expect, it } from "vitest";
import { auditoriaFiltersSchema, periodoUtc } from "./consulta.schemas";
import { sanitizeAdminAuditRead } from "@/core/audit/admin-audit";
import { auditCsv } from "./consulta.csv";

describe("consulta administrativa DAN-43", () => {
  it("valida datas e não aceita ampliar o módulo", () => {
    expect(() => auditoriaFiltersSchema.parse({ modulo: "RH" })).toThrow();
    expect(() =>
      auditoriaFiltersSchema.parse({ inicio: "2026-02-30" }),
    ).toThrow();
    expect(() =>
      auditoriaFiltersSchema.parse({ inicio: "2026-11-12", fim: "2026-11-11" }),
    ).toThrow();
    expect(auditoriaFiltersSchema.parse({}).pagina).toBe(1);
  });
  it("converte dias completos de São Paulo, inclusive horário de verão histórico", () => {
    expect(periodoUtc({ inicio: "2026-11-12", fim: "2026-11-12" })).toEqual({
      gte: new Date("2026-11-12T03:00:00Z"),
      lt: new Date("2026-11-13T03:00:00Z"),
    });
    expect(periodoUtc({ inicio: "2018-11-04", fim: "2018-11-04" })).toEqual({
      gte: new Date("2018-11-04T03:00:00Z"),
      lt: new Date("2018-11-05T02:00:00Z"),
    });
  });
  it("projeta somente campos conhecidos e nunca devolve segredo legado", () => {
    expect(
      sanitizeAdminAuditRead("USUARIO", {
        status: "ATIVO",
        senha: "segredo",
        nested: { token: "x" },
      }),
    ).toEqual({ status: "ATIVO" });
    expect(sanitizeAdminAuditRead("SECRET", { valor: "segredo" })).toBe(
      "[PROTEGIDO]",
    );
    expect(
      sanitizeAdminAuditRead("DESCONHECIDA", { token: "segredo" }),
    ).toBeNull();
    expect(
      sanitizeAdminAuditRead("USUARIO", { status: { token: "segredo" } }),
    ).toEqual({});
  });
  it("rejeita página vazia e parâmetros repetidos não fazem parte do contrato", () => {
    expect(() => auditoriaFiltersSchema.parse({ pagina: "" })).toThrow();
  });
  it("exporta cabeçalho vazio, BOM, aspas, quebras e neutraliza fórmulas", () => {
    expect(auditCsv([])).toMatch(/^\uFEFF/);
    const csv = auditCsv([
      { resumo: '=SUM(1;2)"\nJosé', executor: "\t=1" },
    ] as never);
    expect(csv).toContain('\'=SUM(1;2)""\nJosé');
    expect(csv).toContain("'\t=1");
  });
});
