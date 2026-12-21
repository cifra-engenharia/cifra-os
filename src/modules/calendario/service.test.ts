import { it, expect } from "vitest";
import { permite, publico, eventoSchema, paraGoogle } from "./service";
import { vinculoSchema } from "../rh/funcionarios/funcionarios.schemas";
const alvo = { todos: false, ufs: ["PE"], setores: ["a"], pessoas: ["p"] };
it("combina destinos sem exigir setor", () => {
  expect(publico(alvo, { id: "p", setorId: null, uf: "AL" })).toBe(true);
  expect(publico(alvo, { id: "q", setorId: null, uf: "AL" })).toBe(false);
  expect(publico(alvo, { id: "q", setorId: "a", uf: "AL" })).toBe(true);
  expect(publico(alvo, { id: "q", setorId: null, uf: "PE" })).toBe(true);
});
it("isola as cinco permissões", () => {
  for (const acao of ["editar", "cancelar"] as const)
    for (const proprio of [true, false]) {
      const grant = [
        "calendario.eventos." +
          acao +
          "_" +
          (proprio ? "proprios" : "terceiros"),
      ];
      expect(permite(grant, acao, proprio)).toBe(true);
      expect(permite(grant, acao, !proprio)).toBe(false);
      expect(permite(grant, "criar", true)).toBe(false);
    }
  expect(permite(["calendario.eventos.criar"], "criar", false)).toBe(true);
});
it("limpa setor sem exigir preenchimento", () => {
  const s = vinculoSchema.pick({ setorId: true });
  expect(s.parse({ setorId: "nenhum" })).toEqual({ setorId: null });
  expect(s.parse({})).toEqual({});
});
it("protege detalhes e calcula o fim exclusivo no Google", () => {
  const data = {
    todos: true,
    ufs: [],
    setores: [],
    pessoas: [],
    titulo: "Sigilo",
    categoria: "Reunião",
    inicio: "2026-12-31T00:00",
    fim: "2026-12-31T00:00",
    diaInteiro: true,
    local: "sala",
    link: "",
    descricao: "secreto",
    detalhes: false,
    avisar: true,
  };
  expect(eventoSchema.safeParse({ ...data, diaInteiro: false }).success).toBe(
    false,
  );
  const event = eventoSchema.parse(data);
  const body = paraGoogle(event, "https://example.com");
  expect(JSON.stringify(body)).not.toMatch(/Sigilo|secreto|sala/);
  expect(body.end).toEqual({ date: "2027-01-01" });
});
