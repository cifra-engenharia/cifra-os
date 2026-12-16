import { describe, it, expect } from "vitest";
import { calendario, gruposDoMes } from "./calendario";

describe("Início em horário de Brasília", () => {
  it.each([
    [4, "Boa noite"],
    [5, "Bom dia"],
    [11, "Bom dia"],
    [12, "Boa tarde"],
    [17, "Boa tarde"],
    [18, "Boa noite"],
  ] as const)("saúda às %i", (hora, texto) => {
    expect(
      calendario(new Date(Date.UTC(2026, 11, 16, hora + 3)), " Danilo Humberto")
        .saudacao,
    ).toBe(texto + ", Danilo!");
  });
  it("muda o dia à meia-noite e dispensa nome ausente", () => {
    expect(calendario(new Date("2027-01-01T02:59Z"), null)).toMatchObject({
      dia: 31,
      mes: 12,
      saudacao: "Boa noite!",
    });
    expect(calendario(new Date("2027-01-01T03:00Z"), null)).toMatchObject({
      dia: 1,
      mes: 1,
    });
  });
  it("destaca apenas o dia real e ordena por dia e nome", () => {
    const lista = ["Zélia", "Ana", "Eva", "Bia"].map((nome, i) => ({
      nome,
      mes: 2,
      dia: [28, 28, 29, 2][i],
      fotoId: null,
    }));
    expect(gruposDoMes(lista, 28)).toEqual({
      hoje: [lista[1], lista[0]],
      proximos: [lista[2]],
      passados: [lista[3]],
    });
    expect(gruposDoMes(lista, null).proximos.map((p) => p.dia)).toEqual([
      2, 28, 28, 29,
    ]);
  });
});
