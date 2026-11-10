import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import { localDatabaseUrl } from "@/core/database/environment";

const connectionString = localDatabaseUrl(
  process.env.TEST_DATABASE_URL,
  "test",
);
const connect = () =>
  new Client({
    connectionString,
    options: "-c search_path=test",
    statement_timeout: 5000,
  });
afterAll(() => prismaTest.$disconnect());

describe("concorrência real entre conexões PostgreSQL", () => {
  it("disputa o mutex e o índice de candidatura aberta em conexões distintas", async () => {
    const first = connect(),
      second = connect();
    const actor = randomUUID();
    const ids = [randomUUID(), randomUUID()];
    await prismaTest.usuario.create({
      data: {
        id: actor,
        authUserId: randomUUID(),
        email: `concorrencia-${actor}@cifraengenharia.com.br`,
        tipoUsuario: "ADMIN",
        status: "INATIVO",
      },
    });
    try {
      await first.connect();
      await second.connect();
      await first.query("BEGIN");
      await second.query("BEGIN");
      await first.query(
        "SELECT pg_advisory_xact_lock(hashtextextended('admin.transfer',0))",
      );
      expect(
        (
          await second.query(
            "SELECT pg_try_advisory_xact_lock(hashtextextended('admin.transfer',0)) AS locked",
          )
        ).rows[0].locked,
      ).toBe(false);
      await first.query("ROLLBACK");
      await second.query("ROLLBACK");
      await first.query("BEGIN");
      await second.query("BEGIN");
      const sql =
        "INSERT INTO test.substituicoes_admin (id,admin_origem_id,email,auth_user_id,expira_em,request_id) VALUES ($1,$2,$3,$4,CURRENT_TIMESTAMP+INTERVAL '24 hours',$5)";
      const parameters = (id: string) => [
        id,
        actor,
        `candidato-${id}@cifraengenharia.com.br`,
        randomUUID(),
        randomUUID(),
      ];
      await first.query(sql, parameters(ids[0]));
      const pid = (await second.query("SELECT pg_backend_pid() AS pid")).rows[0]
        .pid;
      let completed = false;
      const competing = second.query(sql, parameters(ids[1])).then(
        () => {
          completed = true;
          return null;
        },
        (error) => {
          completed = true;
          return error;
        },
      );
      let waiting = false;
      for (let n = 0; n < 20; n++) {
        waiting =
          (
            await first.query(
              "SELECT wait_event_type='Lock' AS waiting FROM pg_stat_activity WHERE pid=$1",
              [pid],
            )
          ).rows[0]?.waiting === true;
        if (waiting) break;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      expect(waiting).toBe(true);
      expect(completed).toBe(false);
      await first.query("COMMIT");
      expect(await competing).toMatchObject({
        code: "23505",
        constraint: "uq_substituicao_aberta",
      });
    } finally {
      await Promise.allSettled([
        first.query("ROLLBACK"),
        second.query("ROLLBACK"),
      ]);
      await Promise.allSettled([first.end(), second.end()]);
      await prismaTest.substituicaoAdmin.deleteMany({
        where: { id: { in: ids } },
      });
      await prismaTest.usuario.delete({ where: { id: actor } });
    }
  });
  it("atualização comum do Admin não aguarda o mutex da transferência", async () => {
    const first = connect(),
      second = connect();
    let actor = randomUUID();
    try {
      await first.connect();
      await second.connect();
      await first.query("BEGIN");
      await second.query("BEGIN");
      const existing = await first.query(
        "SELECT id FROM test.usuarios WHERE tipo_usuario='ADMIN' AND status='ATIVO'",
      );
      if (existing.rows.length) actor = existing.rows[0].id;
      else
        await first.query(
          "INSERT INTO test.usuarios(id,auth_user_id,email,tipo_usuario,status,updated_at) VALUES($1,$2,$3,'ADMIN','ATIVO',CURRENT_TIMESTAMP)",
          [actor, randomUUID(), `admin-${actor}@cifraengenharia.com.br`],
        );
      await second.query(
        "SELECT pg_advisory_xact_lock(hashtextextended('admin.transfer',0))",
      );
      await first.query("SET LOCAL statement_timeout='1500ms'");
      await first.query(
        "UPDATE test.usuarios SET versao=versao+1 WHERE id=$1",
        [actor],
      );
      // Executes exactly the deferred work that COMMIT would run, retaining
      // rollback isolation for the sole synthetic Admin fixture.
      await first.query("SET CONSTRAINTS ALL IMMEDIATE");
      expect(
        (
          await first.query("SELECT status FROM test.usuarios WHERE id=$1", [
            actor,
          ])
        ).rows[0].status,
      ).toBe("ATIVO");
    } finally {
      await Promise.allSettled([
        first.query("ROLLBACK"),
        second.query("ROLLBACK"),
      ]);
      await Promise.allSettled([first.end(), second.end()]);
    }
  });
});
