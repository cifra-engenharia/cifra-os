import { describe, expect, it } from "vitest";
import {
  canIncorporate,
  matchesAccessContext,
  permissionsDuringIncorporation,
} from "./incorporacao";

describe("incorporação de usuários", () => {
  const target = {
    id: "target",
    tipoUsuario: "REGULAR",
    status: "ATIVO",
    trocaSenhaObrigatoria: false,
    bloqueioTecnicoEmail: false,
  };

  it("só permite incorporar outra conta regular ativa e apta", () => {
    expect(canIncorporate("operator", target)).toBe(true);
    expect(canIncorporate("target", target)).toBe(false);
    expect(
      canIncorporate("operator", { ...target, tipoUsuario: "ADMIN" }),
    ).toBe(false);
    expect(
      canIncorporate("operator", { ...target, status: "AGUARDANDO_ACESSO" }),
    ).toBe(false);
    expect(
      canIncorporate("operator", { ...target, trocaSenhaObrigatoria: true }),
    ).toBe(false);
    expect(
      canIncorporate("operator", { ...target, bloqueioTecnicoEmail: true }),
    ).toBe(false);
  });

  it("confere o contexto também após o fim da incorporação", () => {
    expect(matchesAccessContext(null, null)).toBe(true);
    expect(matchesAccessContext("during", null)).toBe(false);
    expect(matchesAccessContext("during", "during")).toBe(true);
    expect(matchesAccessContext("after", "during")).toBe(false);
    expect(matchesAccessContext("after", "after")).toBe(true);
  });

  it("permite operações comuns e retira permissões sensíveis e de nova incorporação", () => {
    expect(
      permissionsDuringIncorporation([
        "admin.usuarios.visualizar",
        "portais.administracao.gerenciar",
        "admin.usuarios.redefinir_senha",
        "admin.usuarios.incorporar",
        "admin.perfis.gerenciar_permissoes",
      ]),
    ).toEqual(["admin.usuarios.visualizar", "portais.administracao.gerenciar"]);
  });
});
