import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import { withAdminTransferFixture } from "../admin-transfer-fixture";
import { SecretCrypto } from "@/modules/admin/secrets/secrets.crypto";
import { EnvironmentSecretKeyProvider } from "@/modules/admin/secrets/secrets.keys";
import { PrismaSmtpSecretRepository } from "@/modules/admin/secrets/smtp-secret.repository";
import {
  SmtpSecretService,
  SMTP_SECRET_KEY,
} from "@/modules/admin/secrets/smtp-secret.service";
import { PrismaEntregaRepository } from "@/modules/admin/notificacoes/entregas.repository";

const crypto = new SecretCrypto(
  new EnvironmentSecretKeyProvider({
    SECRETS_ACTIVE_KEY_VERSION: "test",
    SECRETS_MASTER_KEYS: JSON.stringify({
      test: randomBytes(32).toString("base64"),
    }),
  }),
);
afterAll(() => prismaTest.$disconnect());
describe("gestão SMTP transacional", () => {
  it("troca entre preparação e início impede tentativa antiga sem consumir envio", async () => {
    await withAdminTransferFixture(async (db) => {
      const actor = await db.usuario.create({
        data: {
          authUserId: randomUUID(),
          email: `${randomUUID()}@example.test`,
          tipoUsuario: "ADMIN",
          status: "INATIVO",
        },
      });
      const service = new SmtpSecretService(
        new PrismaSmtpSecretRepository(db),
        crypto,
        async () => ({ id: actor.id }),
        async () => "VALIDA",
      );
      const eventId = randomUUID();
      const event = await db.eventoNotificacao.create({
        data: {
          id: eventId,
          tipo: "ADMIN_RECUPERADO",
          alvoId: actor.id,
          ocorridoEm: new Date(),
          requestId: randomUUID(),
          politicaVersao: 1,
          obrigatorio: true,
          pendenciaEmFalha: true,
          situacaoConfiguracao: "COMPLETA",
          titulo: "Fixture SMTP",
          conteudo: "Mensagem fictícia",
          destinatarios: {
            create: {
              canal: "EMAIL",
              email: "smtp@example.test",
              entrega: {
                create: { maxTentativas: 3, intervalosMinutos: [5, 15] },
              },
            },
          },
        },
      });
      const repo = new PrismaEntregaRepository(db),
        owner = randomUUID();
      expect(await repo.adquirir(owner)).toBe(true);
      const item = (await repo.reservar(owner, event.id))!;
      const preparedLegacy = await service.prepare(
        "legada",
        "notificacoes.entrega",
      );
      await service.execute({
        acao: "salvar",
        senha: "primeira",
        revisao: null,
      });
      await service.execute({ acao: "ativar", revisao: 1, confirmada: true });
      expect(
        await repo.iniciar(
          item.id,
          item.execucaoId,
          owner,
          preparedLegacy.smtpRevisao,
        ),
      ).toBe(false);
      const prepared = await service.prepare("legada", "notificacoes.entrega");
      await service.execute({ acao: "salvar", senha: "segunda", revisao: 2 });
      expect(
        await repo.iniciar(
          item.id,
          item.execucaoId,
          owner,
          prepared.smtpRevisao,
        ),
      ).toBe(false);
      expect(
        await db.tentativaEntregaNotificacao.count({
          where: { entregaId: item.id },
        }),
      ).toBe(0);
      const fresh = await service.prepare("legada", "notificacoes.entrega");
      expect(
        await repo.iniciar(item.id, item.execucaoId, owner, fresh.smtpRevisao),
      ).toBe(true);
      await service.execute({ acao: "salvar", senha: "terceira", revisao: 3 });
      // A committed attempt may finish with its captured version.
      expect(fresh.pass).toBe("segunda");
      expect(
        await repo.concluir(item.id, item.execucaoId, owner, "ACEITA"),
      ).toBe("ENVIADA");
    });
  });
  it("substitui envelope sem histórico de valores, mantém metadados e auditoria protegida", async () => {
    await withAdminTransferFixture(async (db) => {
      expect(
        await db.secret.findUnique({ where: { chave: SMTP_SECRET_KEY } }),
      ).toBeNull();
      const actor = await db.usuario.create({
        data: {
          authUserId: randomUUID(),
          email: `${randomUUID()}@example.test`,
          tipoUsuario: "ADMIN",
          status: "INATIVO",
        },
      });
      const repo = new PrismaSmtpSecretRepository(db);
      const service = new SmtpSecretService(
        repo,
        crypto,
        async () => ({ id: actor.id }),
        async () => "VALIDA",
      );
      await service.execute({
        acao: "salvar",
        senha: "smtp-original-ficticia",
        revisao: null,
      });
      const before = await repo.read();
      const metadata = await service.metadata();
      expect(metadata).toHaveProperty("responsavelNome", "Administrador");
      expect(metadata).not.toHaveProperty("responsavelId");
      await service.execute({ acao: "ativar", revisao: 1, confirmada: true });
      await service.execute({
        acao: "salvar",
        senha: "smtp-nova-ficticia",
        revisao: 2,
      });
      expect(await service.resolve("legada", "notificacoes.entrega")).toBe(
        "smtp-nova-ficticia",
      );
      const after = await repo.read();
      expect(after?.envelope.ciphertext).not.toEqual(
        before?.envelope.ciphertext,
      );
      const history = await db.secretVersao.findMany({
        where: { secretId: before!.id },
      });
      expect(history).toHaveLength(1);
      expect(history[0]).toMatchObject({ versao: 1, responsavelId: actor.id });
      expect(JSON.stringify(history)).not.toMatch(
        /ciphertext|nonce|wrappedDek|ficticia/,
      );
      const audits = await db.auditoria.findMany({
        where: { entidadeId: before!.id },
      });
      expect(audits).toHaveLength(3);
      expect(
        audits.every(
          (a) =>
            a.dadosNovos === "[PROTEGIDO]" &&
            a.dadosAnteriores === "[PROTEGIDO]",
        ),
      ).toBe(true);
      expect(JSON.stringify(audits)).not.toMatch(
        /ficticia|ciphertext|wrappedDek/,
      );
      await expect(
        repo.save(
          { ...after!, revisao: 4, responsavelId: randomUUID() },
          3,
          randomUUID(),
        ),
      ).rejects.toThrow();
      expect((await repo.read())?.revisao).toBe(3);
      // Audit context failure happens after the encrypted update and must roll it back.
      await expect(
        repo.save(
          {
            ...after!,
            revisao: 4,
            versao: 3,
            envelope: crypto.encrypt(
              { id: after!.id, chave: SMTP_SECRET_KEY },
              "nao-salvar",
            ),
          },
          3,
          "invalid-request",
        ),
      ).rejects.toThrow();
      expect((await repo.read())?.envelope).toEqual(after!.envelope);
      expect(
        await db.secretVersao.count({ where: { secretId: before!.id } }),
      ).toBe(1);
    });
  });
  it("revalidação atrasada não bloqueia uma substituição concorrente", async () => {
    await withAdminTransferFixture(async (db) => {
      const actor = await db.usuario.create({
        data: {
          authUserId: randomUUID(),
          email: `${randomUUID()}@example.test`,
          tipoUsuario: "ADMIN",
          status: "INATIVO",
        },
      });
      const repo = new PrismaSmtpSecretRepository(db);
      const service = new SmtpSecretService(
        repo,
        crypto,
        async () => ({ id: actor.id }),
        async () => "VALIDA",
      );
      await service.execute({
        acao: "salvar",
        senha: "primeira",
        revisao: null,
      });
      const original = (await repo.read())!;
      await service.execute({ acao: "salvar", senha: "segunda", revisao: 1 });
      await expect(
        repo.save(
          { ...original, status: "INVALIDA", revisao: 2 },
          1,
          randomUUID(),
        ),
      ).rejects.toThrow("O registro mudou");
      expect(await repo.read()).toMatchObject({
        status: "VALIDA",
        versao: 2,
        revisao: 2,
      });
    });
  });
  it.each(["secret_gestao", "secret_versoes"])(
    "%s tem RLS sem policies",
    async (table) => {
      const rows = await prismaTest.$queryRaw<
        Array<{ rls: boolean; policies: bigint }>
      >`SELECT c.relrowsecurity AS rls, COUNT(p.policyname)::bigint AS policies FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_policies p ON p.schemaname=n.nspname AND p.tablename=c.relname WHERE n.nspname='test' AND c.relname=${table} GROUP BY c.relrowsecurity`;
      expect(rows).toEqual([{ rls: true, policies: BigInt(0) }]);
    },
  );
});
