import { describe, expect, it, vi } from "vitest";

import {
  UsuarioTelefoneError,
  UsuarioTelefoneService,
  type UsuarioTelefoneRepository,
} from "./usuario-telefone.service";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ACTOR_ID = "22222222-2222-4222-8222-222222222222";
const REQUEST_ID = "33333333-3333-4333-8333-333333333333";

function makeRepo(overrides: {
  user?: {
    id: string;
    tipoUsuario: "REGULAR" | "ADMIN";
    telefoneFuncional: string | null;
    versao: number;
  } | null;
  updated?: boolean;
}) {
  const tx = {
    user: vi.fn().mockResolvedValue(
      overrides.user === undefined
        ? {
            id: USER_ID,
            tipoUsuario: "REGULAR" as const,
            telefoneFuncional: null,
            versao: 2,
          }
        : overrides.user,
    ),
    update: vi.fn().mockResolvedValue(overrides.updated ?? true),
    audit: vi.fn().mockResolvedValue(undefined),
  };
  const repo: UsuarioTelefoneRepository = {
    withTransaction: vi.fn(async (op) => op(tx)),
  };
  return { repo, tx };
}

describe("UsuarioTelefoneService", () => {
  it("atualiza telefone funcional de conta regular e audita", async () => {
    const { repo, tx } = makeRepo({});
    const service = new UsuarioTelefoneService(repo);

    const result = await service.save({
      id: USER_ID,
      actorId: ACTOR_ID,
      requestId: REQUEST_ID,
      versao: 2,
      telefoneFuncional: "(81) 99999-1234",
    });

    expect(result).toEqual({
      id: USER_ID,
      telefoneFuncional: "(81) 99999-1234",
      versao: 3,
    });
    expect(tx.update).toHaveBeenCalledWith(USER_ID, 2, "(81) 99999-1234");
    expect(tx.audit).toHaveBeenCalledWith(
      expect.objectContaining({
        entity: "USUARIO",
        entityId: USER_ID,
        action: "ATUALIZACAO",
        version: 3,
        changedFields: ["telefoneFuncionalDefinido"],
      }),
    );
  });

  it("permite limpar telefone funcional enviando string vazia", async () => {
    const { repo, tx } = makeRepo({
      user: {
        id: USER_ID,
        tipoUsuario: "REGULAR",
        telefoneFuncional: "(81) 99999-1234",
        versao: 4,
      },
    });
    const service = new UsuarioTelefoneService(repo);

    const result = await service.save({
      id: USER_ID,
      actorId: ACTOR_ID,
      requestId: REQUEST_ID,
      versao: 4,
      telefoneFuncional: "   ",
    });

    expect(result).toEqual({
      id: USER_ID,
      telefoneFuncional: null,
      versao: 5,
    });
    expect(tx.update).toHaveBeenCalledWith(USER_ID, 4, null);
  });

  it("bloqueia alteração para conta ADMIN ou conflito de versão", async () => {
    const adminCase = makeRepo({
      user: {
        id: USER_ID,
        tipoUsuario: "ADMIN",
        telefoneFuncional: null,
        versao: 1,
      },
    });
    await expect(
      new UsuarioTelefoneService(adminCase.repo).save({
        id: USER_ID,
        actorId: ACTOR_ID,
        requestId: REQUEST_ID,
        versao: 1,
        telefoneFuncional: "(81) 99999-1234",
      }),
    ).rejects.toMatchObject({
      name: "UsuarioTelefoneError",
      code: "CONTA_ADMIN",
    } satisfies Partial<UsuarioTelefoneError>);

    const conflictCase = makeRepo({ updated: false });
    await expect(
      new UsuarioTelefoneService(conflictCase.repo).save({
        id: USER_ID,
        actorId: ACTOR_ID,
        requestId: REQUEST_ID,
        versao: 2,
        telefoneFuncional: "(81) 99999-1234",
      }),
    ).rejects.toMatchObject({
      name: "UsuarioTelefoneError",
      code: "CONFLITO",
    } satisfies Partial<UsuarioTelefoneError>);
  });
});
