import { randomUUID } from "node:crypto";
import { afterAll, expect, it, vi } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import { PrismaSessionPolicyRepository } from "@/modules/auth/session/session-policy.repository";
import { AuthorizationService } from "@/modules/auth/authorization/authorization.service";
import { PrismaAuthorizationRepository } from "@/modules/auth/authorization/authorization.repository";
import {
  CONTEXTO_ACESSO,
  INCORPORAR_USUARIO,
  METODO_REQUISICAO,
} from "@/modules/auth/incorporacao/incorporacao";
import {
  changeIncorporation,
  resolveIncorporatedAccess,
} from "@/modules/auth/incorporacao/runtime";
import { PortalHistoricoRepository } from "@/modules/gti/portal-historico.repository";
import { PortalRepository } from "@/modules/gti/portais.repository";
import { portalRascunhoSchema } from "@/modules/gti/portal-rascunho";
import { informarLotacao } from "@/modules/auth/lotacao/informar-lotacao.action";

const request = vi.hoisted(() => ({
  headers: new Headers(),
  sessionId: "",
  operatorId: "",
  operatorEmail: "",
}));

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("@/core/database/prisma", async () => {
  const { prismaTest } = await import("@/core/database/prisma-test");
  return { prisma: prismaTest };
});
vi.mock("@/modules/auth/session/runtime", () => ({
  createSessionRuntime: async () => ({
    authGateway: {
      getClaims: async () => ({
        session_id: request.sessionId,
        email: request.operatorEmail,
      }),
    },
    resolveAccess: {
      execute: async () => ({
        status: "AUTORIZADO",
        usuarioId: request.operatorId,
        tipoUsuario: "REGULAR",
        identificacao: request.operatorEmail,
      }),
    },
  }),
}));

afterAll(() => db.$disconnect());

it("isola a sessão, aplica as permissões do alvo e preserva o operador no histórico", async () => {
  const fixture = randomUUID();
  const firstSession = randomUUID();
  const secondSession = randomUUID();
  const operator = await db.usuario.create({
    data: {
      authUserId: randomUUID(),
      email: "operator-" + fixture + "@example.test",
      status: "ATIVO",
    },
  });
  const target = await db.usuario.create({
    data: {
      authUserId: randomUUID(),
      email: "target-" + fixture + "@example.test",
      status: "ATIVO",
    },
  });
  const profileIds: string[] = [];
  let portalId: string | undefined;

  async function givePermissions(usuarioId: string, codes: string[]) {
    const profile = await db.perfil.create({ data: { nome: randomUUID() } });
    profileIds.push(profile.id);
    await db.usuarioPerfil.create({
      data: { usuarioId, perfilId: profile.id },
    });
    for (const codigo of codes) {
      const permission = await db.permissao.upsert({
        where: { codigo },
        create: { codigo },
        update: {},
      });
      await db.perfilPermissao.create({
        data: { perfilId: profile.id, permissaoId: permission.id },
      });
    }
  }

  try {
    request.operatorId = operator.id;
    request.operatorEmail = operator.email;
    request.sessionId = firstSession;
    const now = new Date();
    await db.sessaoAplicacao.createMany({
      data: [firstSession, secondSession].map((sessionId) => ({
        sessionId,
        usuarioId: operator.id,
        iniciadaEm: now,
        ultimaAtividadeEm: now,
        timeoutInatividadeMinutos: 30,
        duracaoMaximaHoras: 8,
      })),
    });
    await expect(
      changeIncorporation({ targetId: target.id, expectedContext: null }),
    ).rejects.toMatchObject({ code: "ACCESS_DENIED" });
    await givePermissions(operator.id, [
      INCORPORAR_USUARIO,
      "admin.usuarios.visualizar",
      "rh.cargos.visualizar",
    ]);
    await givePermissions(target.id, [
      "portais.administracao.gerenciar",
      "admin.usuarios.redefinir_senha",
    ]);
    const { revision } = await changeIncorporation({
      targetId: target.id,
      expectedContext: null,
    });
    await expect(
      changeIncorporation({ targetId: target.id, expectedContext: revision }),
    ).rejects.toMatchObject({ code: "ACCESS_DENIED" });

    const auth = new AuthorizationService(
      { execute: resolveIncorporatedAccess },
      new PrismaAuthorizationRepository(db),
    );
    request.headers = new Headers({ [METODO_REQUISICAO]: "POST" });
    await expect(
      auth.requirePermission("portais.administracao.gerenciar"),
    ).rejects.toMatchObject({ code: "ACCESS_CONTEXT_CHANGED" });

    request.headers = new Headers({
      [METODO_REQUISICAO]: "POST",
      [CONTEXTO_ACESSO]: revision,
    });
    await expect(
      auth.requirePermission("rh.cargos.visualizar"),
    ).rejects.toMatchObject({ code: "ACCESS_DENIED" });
    await expect(
      auth.requirePermission("admin.usuarios.redefinir_senha"),
    ).rejects.toMatchObject({ code: "ACCESS_DENIED" });
    const actor = await auth.requirePermission(
      "portais.administracao.gerenciar",
    );
    expect(actor.usuarioId).toBe(target.id);

    request.headers = new Headers({ [METODO_REQUISICAO]: "POST" });
    const form = new FormData();
    form.set("ufLotacao", "PI");
    await expect(informarLotacao(null, form)).rejects.toMatchObject({
      code: "ACCESS_CONTEXT_CHANGED",
    });
    request.headers = new Headers({ [METODO_REQUISICAO]: "POST" });
    form.set(CONTEXTO_ACESSO, revision);
    await expect(informarLotacao(null, form)).rejects.toThrow("NEXT_REDIRECT");
    expect(await db.usuario.findUniqueOrThrow({ where: { id: target.id } }))
      .toMatchObject({ ufLotacao: "PI" });
    expect(await db.usuario.findUniqueOrThrow({ where: { id: operator.id } }))
      .toMatchObject({ ufLotacao: null });
    expect(await db.auditoria.findFirstOrThrow({
      where: { entidadeId: target.id, acao: "INFORMAR_LOTACAO" },
    })).toMatchObject({
      usuarioId: operator.id,
      usuarioIncorporadoId: target.id,
      usuarioIncorporadoEmail: target.email,
    });

    const portal = await new PortalRepository(db).salvar(
      portalRascunhoSchema.parse({
        nome: fixture,
        tipo: "LINKS_FORMULARIOS",
        locais: [{ uf: "PI", area: "OPERACIONAL" }],
      }),
      actor.usuarioId,
      fixture,
    );
    portalId = portal.id;
    const event = await db.auditoria.findFirstOrThrow({
      where: { entidadeId: portal.id, requestId: fixture },
    });
    expect(event).toMatchObject({
      usuarioId: operator.id,
      usuarioIncorporadoId: target.id,
      usuarioIncorporadoEmail: target.email,
    });
    const history = await new PortalHistoricoRepository(db).consultar(
      portal.id,
      1,
    );
    expect(history?.eventos[0]).toMatchObject({
      executor: operator.email,
      incorporado: target.email,
    });

    request.sessionId = secondSession;
    request.headers = new Headers();
    expect(await auth.requireAuthenticatedUser()).toMatchObject({
      usuarioId: operator.id,
      contextoAcesso: null,
    });
    request.sessionId = firstSession;
    const exited = await changeIncorporation({
      targetId: null,
      expectedContext: revision,
    });
    request.headers = new Headers({
      [METODO_REQUISICAO]: "POST",
      [CONTEXTO_ACESSO]: revision,
    });
    await expect(auth.requireAuthenticatedUser()).rejects.toMatchObject({
      code: "ACCESS_CONTEXT_CHANGED",
    });
    request.headers = new Headers();
    expect(await auth.requireAuthenticatedUser()).toMatchObject({
      usuarioId: operator.id,
      contextoAcesso: exited.revision,
    });

    const restarted = await changeIncorporation({
      targetId: target.id,
      expectedContext: exited.revision,
    });
    await db.usuario.update({
      where: { id: target.id },
      data: { status: "INATIVO" },
    });
    await db.usuario.update({
      where: { id: target.id },
      data: { status: "ATIVO" },
    });
    request.headers = new Headers({
      [METODO_REQUISICAO]: "GET",
      [CONTEXTO_ACESSO]: restarted.revision,
    });
    await expect(auth.requireAuthenticatedUser()).rejects.toMatchObject({
      code: "ACCESS_CONTEXT_CHANGED",
    });
    expect(
      await db.sessaoAplicacao.findUnique({
        where: { sessionId: firstSession },
      }),
    ).toMatchObject({ usuarioIncorporadoId: null });

    request.sessionId = secondSession;
    await changeIncorporation({ targetId: target.id, expectedContext: null });
    const sessionRepository = new PrismaSessionPolicyRepository(db);
    await sessionRepository.revoke(secondSession, target.authUserId);
    expect(await sessionRepository.find(secondSession)).not.toBeNull();
    await sessionRepository.revoke(secondSession, operator.authUserId);
    request.headers = new Headers();
    await expect(auth.requireAuthenticatedUser()).rejects.toMatchObject({
      code: "AUTHENTICATION_REQUIRED",
    });

    request.sessionId = firstSession;
    const original = await auth.requireAuthenticatedUser();
    await changeIncorporation({
      targetId: target.id,
      expectedContext: original.contextoAcesso ?? null,
    });
    await db.usuarioPerfil.deleteMany({ where: { usuarioId: operator.id } });
    await db.usuarioPerfil.create({
      data: { usuarioId: operator.id, perfilId: profileIds[0] },
    });
    request.headers = new Headers();
    expect(await auth.requireAuthenticatedUser()).toMatchObject({
      usuarioId: operator.id,
    });
    expect(
      await db.sessaoAplicacao.findUnique({
        where: { sessionId: firstSession },
      }),
    ).toMatchObject({ usuarioIncorporadoId: null });
  } finally {
    await db.auditoria.deleteMany({
      where: { entidadeId: target.id, acao: "INFORMAR_LOTACAO" },
    });
    if (portalId) {
      await db.auditoria.deleteMany({
        where: { entidadeId: portalId, requestId: fixture },
      });
      await db.portal.delete({ where: { id: portalId } });
    }
    await db.usuario.deleteMany({
      where: { id: { in: [operator.id, target.id] } },
    });
    await db.perfil.deleteMany({ where: { id: { in: profileIds } } });
  }
});
