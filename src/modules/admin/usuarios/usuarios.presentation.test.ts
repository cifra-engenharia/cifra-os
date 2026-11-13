import { describe, expect, it } from "vitest";
import { presentUsuario, presentUsuarioDetail } from "./usuarios.presentation";
import type { UsuarioDetailRecord } from "./usuarios.repository";

describe("último login na apresentação", () => {
  it.each([null, new Date("2026-11-13T14:00:00Z")])(
    "lista e detalhe preservam %s",
    (ultimoLogin) => {
      const usuario = {
        id: "id",
        email: "sintetico@empresa.test",
        tipoUsuario: "REGULAR",
        status: "ATIVO",
        funcionario: null,
        perfis: [],
        redefinicoesRecebidas: [],
        ultimoLogin,
      } as unknown as UsuarioDetailRecord;
      const expected = ultimoLogin?.toISOString() ?? null;
      expect(presentUsuario(usuario).ultimoLogin).toBe(expected);
      expect(
        presentUsuarioDetail({ usuario, historico: [], todasPermissoes: [] })
          .ultimoLogin,
      ).toBe(expected);
    },
  );
});
