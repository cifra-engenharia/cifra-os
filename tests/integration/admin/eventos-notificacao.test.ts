import { randomInt, randomUUID } from "node:crypto";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";
import { beforeEach, afterAll, afterEach, describe, expect, it } from "vitest";
import { prismaTest as baseDatabase } from "@/core/database/prisma-test";
import { createRollbackTestDatabase } from "../admin-transfer-fixture";
import type { PrismaClient } from "@/generated/prisma/client";
import { PrismaEventoNotificacaoRepository } from "@/modules/admin/notificacoes/eventos.repository";
import {
  EventoNotificacaoService,
  notificarCadastroConfirmado,
} from "@/modules/admin/notificacoes/eventos.service";
import { PrismaEntregaRepository } from "@/modules/admin/notificacoes/entregas.repository";
import { EntregaNotificacaoService } from "@/modules/admin/notificacoes/entregas.service";
import { PrismaNotificacaoRepository } from "@/modules/admin/notificacoes/notificacoes.repository";
import {
  CONFIGURACOES_CATALOGO,
  NOTIFICACOES_RH_EMAILS,
} from "@/modules/admin/configuracoes/configuracoes.catalog";
import { ConfiguracaoService } from "@/modules/admin/configuracoes/configuracoes.service";
import { PrismaConfiguracaoRepository } from "@/modules/admin/configuracoes/configuracoes.repository";

let failAudit = false;
const extended = baseDatabase.$extends({
  query: {
    auditoria: {
      create: async ({ args, query }) => {
        if (failAudit && args.data.entidade === "EVENTO_NOTIFICACAO")
          throw new Error("falha final simulada");
        return query(args);
      },
    },
  },
}) as unknown as PrismaClient;
const rollbackDatabase = createRollbackTestDatabase({
  isolateAdmin: true,
  client: extended,
});
const prismaTest = rollbackDatabase.database;
beforeEach(async () => {
  failAudit = false;
  await rollbackDatabase.begin();
});

const users: string[] = [],
  requests: string[] = [],
  events: string[] = [];
const employees: string[] = [];
let configCreated = false;
const context = (actorId: string | null = null) => {
  const requestId = randomUUID();
  requests.push(requestId);
  return { requestId, actorId };
};
async function user(admin = false) {
  const id = randomUUID();
  users.push(id);
  let funcionarioId: string | undefined;
  if (!admin) {
    const employee = await prismaTest.funcionario.create({
      data: {
        ...createFuncionarioPessoaData(),
        cpf: randomInt(10_000_000_000, 99_999_999_999).toString(),
      },
    });
    funcionarioId = employee.id;
    employees.push(employee.id);
  }
  await prismaTest.usuario.create({
    data: {
      id,
      authUserId: randomUUID(),
      funcionarioId,
      email: `${id}@cifraengenharia.com.br`,
      tipoUsuario: admin ? "ADMIN" : "REGULAR",
      status: "ATIVO",
    },
  });
  return id;
}
const service = (client: PrismaClient = prismaTest) =>
  new EventoNotificacaoService(new PrismaEventoNotificacaoRepository(client));
function occurrence(alvoId: string, tipo = "VINCULO_ENCERRADO_USUARIO_ATIVO") {
  const eventoId = randomUUID();
  events.push(eventoId);
  return { eventoId, alvoId, tipo, ocorridoEm: new Date() };
}
function settings(admin: string) {
  return new ConfiguracaoService(
    CONFIGURACOES_CATALOGO,
    new PrismaConfiguracaoRepository(prismaTest),
    async () => ({ usuarioId: admin }),
  );
}
async function emails(
  admin: string,
  valor: string,
  versao: number | null = null,
) {
  if (!configCreated) {
    expect(
      await prismaTest.configuracao.findUnique({
        where: { chave: NOTIFICACOES_RH_EMAILS },
      }),
    ).toBeNull();
    configCreated = true;
  }
  const ctx = context(admin);
  return settings(admin).update(
    { chave: NOTIFICACOES_RH_EMAILS, valor, versao },
    { usuarioId: admin, requestId: ctx.requestId },
  );
}
afterEach(async () => {
  try {
    await rollbackDatabase.rollback();
  } finally {
    employees.length = users.length = requests.length = events.length = 0;
    configCreated = false;
  }
});
afterAll(() => baseDatabase.$disconnect());

describe("eventos congelados no Docker / test", () => {
  it("avisa cada gestor uma vez e impede envio após revogação ou troca de e-mail", async () => {
    const admin = await user(true);
    const gestor = await user();
    const alterado = await user();
    const alvo = await user();
    const inativo = await user();
    const semAcesso = await user();
    await prismaTest.usuario.update({
      where: { id: inativo },
      data: { status: "INATIVO" },
    });
    for (const ativo of [true, true, false]) {
      await prismaTest.perfil.create({
        data: {
          nome: randomUUID(),
          ativo,
          permissoes: {
            create: {
              permissao: {
                connect: { codigo: "admin.usuarios.gerenciar_perfis" },
              },
            },
          },
          usuarios: {
            create: (ativo ? [gestor, alterado, inativo] : [semAcesso]).map(
              (usuarioId) => ({ usuarioId }),
            ),
          },
        },
      });
    }
    const avisos = new PrismaNotificacaoRepository(prismaTest);
    const antes = await avisos.countNew(gestor);
    const repo = new PrismaEventoNotificacaoRepository(prismaTest);
    await prismaTest.$transaction((tx) =>
      notificarCadastroConfirmado(
        repo.transaction(tx),
        alvo,
        randomUUID(),
        new Date(),
      ),
    );
    expect(await avisos.countNew(gestor)).toBe(antes + 1);
    const evento = await prismaTest.eventoNotificacao.findFirstOrThrow({
      where: { alvoId: alvo },
      include: {
        destinatarios: { include: { notificacao: true, entrega: true } },
      },
    });
    for (const id of [admin, gestor, alterado]) {
      const destinos = evento.destinatarios.filter((d) => d.usuarioId === id);
      expect(destinos).toHaveLength(2);
      expect(
        destinos.find((d) => d.canal === "ERP")?.notificacao,
      ).toMatchObject({
        status: "NOVA",
        conteudo: evento.conteudo,
        destinatarioId: id,
      });
      expect(destinos.find((d) => d.canal === "EMAIL")).toMatchObject({
        email: `${id}@cifraengenharia.com.br`,
        entrega: { status: "PENDENTE" },
      });
    }
    expect(
      evento.destinatarios.some((d) =>
        [inativo, semAcesso, alvo].some((id) => id === d.usuarioId),
      ),
    ).toBe(false);
    await prismaTest.usuarioPerfil.deleteMany({ where: { usuarioId: gestor } });
    await prismaTest.usuario.update({
      where: { id: alterado },
      data: { email: `novo-${alterado}@cifraengenharia.com.br` },
    });
    const enviados: string[] = [];
    const fila = new EntregaNotificacaoService(
      new PrismaEntregaRepository(prismaTest),
      {
        async enviar(item) {
          expect(item.cadastroUsuarioId).toBe(alvo);
          enviados.push(item.email);
          return "ACEITA";
        },
      },
      () => 0,
    );
    const resultado = await fila.processarCadastro(evento.id);
    expect(resultado.falhas).toBe(2);
    expect(enviados.some((email) => email.includes(alterado))).toBe(false);
    expect(enviados).toContain(`${admin}@cifraengenharia.com.br`);
    expect(enviados).not.toContain(`${gestor}@cifraengenharia.com.br`);
  });
  it("registra recuperação e alerta de RH enquanto o Admin precisa trocar a senha temporária", async () => {
    const admin = await user(true),
      target = await user();
    await prismaTest.usuario.update({
      where: { id: admin },
      data: { trocaSenhaObrigatoria: true },
    });
    const recovery = await service().registrar(
      occurrence(admin, "ADMIN_RECUPERADO"),
      context(),
    );
    const rh = await service().registrar(occurrence(target), context());
    expect(recovery.destinatarios).toHaveLength(2);
    expect(rh.destinatarios[0]).toMatchObject({
      canal: "ERP",
      usuarioId: admin,
    });
    expect(
      await prismaTest.entregaNotificacao.count({
        where: { destinatario: { eventoId: rh.id } },
      }),
    ).toBe(0);
    expect(
      await prismaTest.usuario.findUnique({ where: { id: admin } }),
    ).toMatchObject({ trocaSenhaObrigatoria: true });
  });
  it("captura ERP e e-mail do próprio Admin e preserva após mudança do e-mail", async () => {
    const admin = await user(true),
      input = occurrence(admin, "ADMIN_RECUPERADO");
    const first = await service().registrar(input, context(admin));
    expect(first).toMatchObject({
      obrigatorio: true,
      politicaVersao: 1,
      pendenciaEmFalha: true,
      pendenciaId: null,
      situacaoConfiguracao: "COMPLETA",
    });
    expect(first.destinatarios).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          canal: "ERP",
          usuarioId: admin,
          notificacaoId: expect.any(String),
          email: null,
        }),
        expect.objectContaining({
          canal: "EMAIL",
          usuarioId: admin,
          email: `${admin}@cifraengenharia.com.br`,
          notificacaoId: null,
        }),
      ]),
    );
    await prismaTest.usuario.update({
      where: { id: admin },
      data: { email: `novo-${admin}@cifraengenharia.com.br` },
    });
    expect(await service().registrar(input, context())).toEqual(first);
    expect(await service().consultarParaEntrega(input.eventoId)).toEqual(first);
    const audits = await prismaTest.auditoria.findMany({
      where: { requestId: first.requestId },
    });
    expect(audits).toHaveLength(2);
    expect(JSON.stringify({ first, audits })).not.toMatch(
      /senha|password|token|credential|secret/i,
    );
  });
  it("cria avaliação sem inativação e congela lista, sem exigir usuários para os e-mails", async () => {
    const admin = await user(true),
      target = await user();
    const config = await emails(
      admin,
      "RH@cifraengenharia.com.br;rh@cifraengenharia.com.br\ndp@cifraengenharia.com.br",
    );
    const input = occurrence(target),
      first = await service().registrar(input, context(admin));
    expect(
      first.destinatarios
        .filter((x) => x.canal === "EMAIL")
        .map((x) => x.email)
        .sort(),
    ).toEqual(["dp@cifraengenharia.com.br", "rh@cifraengenharia.com.br"]);
    expect(
      first.destinatarios
        .filter((x) => x.canal === "EMAIL")
        .every((x) => x.usuarioId === null),
    ).toBe(true);
    expect(
      await prismaTest.pendenciaAdministrativa.findUnique({
        where: { id: first.pendenciaId! },
      }),
    ).toMatchObject({
      prioridade: "ALTA",
      status: "ABERTA",
      alvo: target,
      responsavelId: admin,
    });
    expect(
      await prismaTest.usuario.findUnique({ where: { id: target } }),
    ).toMatchObject({ status: "ATIVO" });
    await emails(admin, "outro@cifraengenharia.com.br", config.versao);
    expect(await service().registrar(input, context())).toEqual(first);
    const next = await service().registrar(occurrence(target), context());
    expect(
      next.destinatarios.filter((x) => x.canal === "EMAIL").map((x) => x.email),
    ).toEqual(["outro@cifraengenharia.com.br"]);
    expect(next.pendenciaId).toBe(first.pendenciaId);
    expect(
      await prismaTest.pendenciaAdministrativa.findUnique({
        where: { id: first.pendenciaId! },
      }),
    ).toMatchObject({ contadorRecorrencia: 2 });
  });
  it("registra lista ausente, mantém ERP/pendência e não preenche retroativamente", async () => {
    const admin = await user(true),
      target = await user();
    const input = occurrence(target),
      first = await service().registrar(input, context());
    expect(first).toMatchObject({
      situacaoConfiguracao: "SEM_DESTINATARIOS_EMAIL",
      pendenciaId: expect.any(String),
      destinatarios: [expect.objectContaining({ canal: "ERP" })],
    });
    await emails(admin, "rh@cifraengenharia.com.br");
    expect(await service().registrar(input, context())).toEqual(first);
  });
  it("mantém idempotência das repetições e rejeita reutilização para outro alvo/evento", async () => {
    const admin = await user(true),
      target = await user(),
      other = await user();
    const input = occurrence(target);
    const result = await Promise.all(
      Array.from({ length: 5 }, () =>
        service().registrar(input, context(admin)),
      ),
    );
    expect(
      result.every(
        (r) =>
          r.id === result[0].id &&
          r.destinatarios[0].id === result[0].destinatarios[0].id,
      ),
    ).toBe(true);
    expect(
      await prismaTest.notificacao.count({ where: { destinatarioId: admin } }),
    ).toBe(1);
    expect(
      await prismaTest.pendenciaAdministrativa.findUnique({
        where: { id: result[0].pendenciaId! },
      }),
    ).toMatchObject({ contadorRecorrencia: 1 });
    for (const extra of [
      { alvoId: other },
      { tipo: "ADMIN_RECUPERADO", alvoId: admin },
    ]) {
      await expect(
        service().registrar({ ...input, ...extra }, context()),
      ).rejects.toMatchObject({ code: "EVENTO_CONFLITANTE" });
    }
  });
  it("desfaz ocorrência, avisos, pendência e histórico se auditoria final falhar", async () => {
    const admin = await user(true),
      target = await user(),
      input = occurrence(target);
    failAudit = true;
    await expect(service().registrar(input, context(admin))).rejects.toThrow(
      "falha final simulada",
    );
    expect(await service().consultarParaEntrega(input.eventoId)).toBeNull();
    expect(
      await prismaTest.notificacao.count({ where: { destinatarioId: admin } }),
    ).toBe(0);
    expect(
      await prismaTest.pendenciaAdministrativa.count({
        where: { alvo: target },
      }),
    ).toBe(0);
    expect(
      await prismaTest.auditoria.count({
        where: { requestId: { in: requests } },
      }),
    ).toBe(0);
  });
  it("retorna erro controlado sem Admin elegível e não grava sucesso parcial", async () => {
    const target = await user(),
      input = occurrence(target);
    await expect(service().registrar(input, context())).rejects.toMatchObject({
      code: "EVENTO_ADMIN_INDISPONIVEL",
    });
    expect(await service().consultarParaEntrega(input.eventoId)).toBeNull();
  });
  it("não aceita regular como Admin recuperado nem alvo inativo para alerta de vínculo", async () => {
    const admin = await user(true),
      target = await user();
    await expect(
      service().registrar(occurrence(target, "ADMIN_RECUPERADO"), context()),
    ).rejects.toMatchObject({ code: "EVENTO_ADMIN_INDISPONIVEL" });
    await prismaTest.usuario.update({
      where: { id: target },
      data: { status: "INATIVO" },
    });
    await expect(
      service().registrar(occurrence(target), context(admin)),
    ).rejects.toMatchObject({ code: "EVENTO_ALVO_INVALIDO" });
  });
  it("protege lista de regular, dados inválidos e reutilização de versão", async () => {
    const admin = await user(true),
      regular = await user();
    const config = await emails(admin, "rh@cifraengenharia.com.br");
    await expect(
      settings(admin).update(
        { chave: NOTIFICACOES_RH_EMAILS, valor: "", versao: config.versao },
        { usuarioId: regular, requestId: context().requestId },
      ),
    ).rejects.toMatchObject({ code: "CONFIGURACAO_ACESSO_NEGADO" });
    await expect(
      emails(admin, "externo@example.test", config.versao),
    ).rejects.toMatchObject({ code: "CONFIGURACAO_VALOR_INVALIDO" });
    const results = await Promise.allSettled([
      emails(admin, "a@cifraengenharia.com.br", config.versao),
      emails(admin, "b@cifraengenharia.com.br", config.versao),
    ]);
    expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(results.find((x) => x.status === "rejected")).toMatchObject({
      reason: { code: "CONFIGURACAO_CONFLITO_VERSAO" },
    });
  });
  it("mantém RLS sem policies nas duas estruturas novas", async () => {
    const rows = await prismaTest.$queryRaw<
      Array<{ relname: string; rls: boolean; policies: bigint }>
    >`
      SELECT c.relname, c.relrowsecurity AS rls, count(p.policyname)::bigint AS policies
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN pg_policies p ON p.schemaname=n.nspname AND p.tablename=c.relname
      WHERE n.nspname=current_schema() AND c.relname IN ('eventos_notificacao', 'destinatarios_evento_notificacao')
      GROUP BY c.relname, c.relrowsecurity`;
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.rls && r.policies === BigInt(0))).toBe(true);
  });
});
