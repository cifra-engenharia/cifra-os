import { describe, expect, it, vi } from "vitest";
import { normalizeNome, statusComPerfil } from "./perfis.rules";
import { cadastroSchema } from "./perfis.schemas";
import { PerfilService } from "./perfis.service";
import type { PerfilRepository } from "./perfis.repository";

describe("regras de perfis", () => {
  it("normaliza caixa e espaços, preservando acentos", () => {
    expect(normalizeNome(" operador   RH ")).toBe(normalizeNome("Operador RH"));
    expect(normalizeNome("Secretaria")).not.toBe(normalizeNome("Secretária"));
    expect(cadastroSchema.parse({ nome: " Operador   RH " }).nome).toBe(
      "Operador RH",
    );
  });
  it("não aceita status ou executor no cadastro", () => {
    expect(
      cadastroSchema.safeParse({ nome: "Perfil", ativo: false }).success,
    ).toBe(false);
    expect(
      cadastroSchema.safeParse({ nome: "Perfil", actorId: "externo" }).success,
    ).toBe(false);
  });
  it.each([
    ["REGULAR", "ATIVO", false, "AGUARDANDO_ACESSO"],
    ["REGULAR", "ATIVO", true, "ATIVO"],
    ["REGULAR", "AGUARDANDO_ACESSO", true, "ATIVO"],
    ["REGULAR", "INATIVO", true, "INATIVO"],
    ["REGULAR", "INATIVO", false, "INATIVO"],
    ["ADMIN", "ATIVO", false, "ATIVO"],
  ] as const)(
    "%s %s com perfil ativo %s resulta em %s",
    (tipo, status, ativo, expected) => {
      expect(statusComPerfil(tipo, status, ativo)).toBe(expected);
    },
  );
  it("autoriza antes de consultar persistência", async () => {
    const repository = { list: vi.fn(), withTransaction: vi.fn() };
    const authorize = vi.fn().mockRejectedValue(new Error("negado"));
    const service = new PerfilService(
      repository as unknown as PerfilRepository,
      authorize,
    );
    await expect(service.list({})).rejects.toThrow("negado");
    await expect(service.create({}, "request")).rejects.toThrow("negado");
    await expect(service.update("id", {}, "request")).rejects.toThrow("negado");
    await expect(service.preview("id", {})).rejects.toThrow("negado");
    await expect(service.changeStatus("id", {}, "request")).rejects.toThrow(
      "negado",
    );
    expect(authorize.mock.calls.map(([permission]) => permission)).toEqual([
      "admin.perfis.visualizar",
      "admin.perfis.gerenciar",
      "admin.perfis.gerenciar",
      "admin.perfis.alterar_status",
      "admin.perfis.alterar_status",
    ]);
    expect(repository.list).not.toHaveBeenCalled();
    expect(repository.withTransaction).not.toHaveBeenCalled();
  });
});
