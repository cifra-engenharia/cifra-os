import { readFileSync } from "node:fs";
import { prismaTest } from "@/core/database/prisma-test";
import { afterAll, describe, expect, it } from "vitest";

afterAll(() => prismaTest.$disconnect());

describe("migration de vigência fixa", () => {
  it("preserva contratos e auditorias e remove somente configuração e permissões obsoletas", async () => {
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`CREATE TEMP TABLE vf_contratos (
        id integer PRIMARY KEY, codigo text, valor numeric, versao integer,
        nv_alerta smallint CONSTRAINT ck_contratos_nv_alerta CHECK (nv_alerta BETWEEN 1 AND 5)
      ) ON COMMIT DROP`);
      await tx.$executeRawUnsafe(
        `CREATE TYPE pg_temp."vf_StatusVigencia" AS ENUM ('REGULAR')`,
      );
      await tx.$executeRawUnsafe(
        `CREATE TYPE pg_temp."vf_SemaforoVigencia" AS ENUM ('VERDE')`,
      );
      await tx.$executeRawUnsafe(`CREATE TEMP TABLE vf_faixas_vigencia (
        status pg_temp."vf_StatusVigencia", semaforo pg_temp."vf_SemaforoVigencia"
      ) ON COMMIT DROP`);
      await tx.$executeRawUnsafe(
        `CREATE TEMP TABLE vf_permissoes (id integer PRIMARY KEY, codigo text) ON COMMIT DROP`,
      );
      await tx.$executeRawUnsafe(`CREATE TEMP TABLE vf_perfis_permissoes (
        perfil_id integer, permissao_id integer REFERENCES vf_permissoes(id) ON DELETE CASCADE
      ) ON COMMIT DROP`);
      await tx.$executeRawUnsafe(
        `CREATE TEMP TABLE vf_auditorias (dados jsonb) ON COMMIT DROP`,
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO vf_contratos VALUES (1, 'preservar', 120.50, 4, 2), (2, NULL, NULL, 1, NULL)`,
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO vf_faixas_vigencia VALUES ('REGULAR', 'VERDE')`,
      );
      await tx.$executeRawUnsafe(`INSERT INTO vf_permissoes VALUES
        (1, 'licitacoes.configuracoes_vigencia.visualizar'),
        (2, 'licitacoes.configuracoes_vigencia.editar'),
        (3, 'licitacoes.contratos.visualizar')`);
      await tx.$executeRawUnsafe(
        `INSERT INTO vf_perfis_permissoes VALUES (1, 1), (1, 2), (1, 3)`,
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO vf_auditorias VALUES ('{"nvAlerta":2,"entidade":"FAIXA_VIGENCIA"}')`,
      );
      const before =
        await tx.$queryRaw`SELECT id, codigo, valor, versao FROM vf_contratos ORDER BY id`;
      const audits = await tx.$queryRaw`SELECT * FROM vf_auditorias`;
      const sql = readFileSync(
        "prisma/migrations/0019_vigencia_fixa/migration.sql",
        "utf8",
      )
        .replaceAll('"contratos"', '"vf_contratos"')
        .replaceAll('"faixas_vigencia"', '"vf_faixas_vigencia"')
        .replaceAll('"permissoes"', '"vf_permissoes"')
        .replaceAll('"StatusVigencia"', 'pg_temp."vf_StatusVigencia"')
        .replaceAll('"SemaforoVigencia"', 'pg_temp."vf_SemaforoVigencia"');
      for (const statement of sql
        .replace(/--[^\n]*/g, "")
        .split(";")
        .filter((part) => part.trim()))
        await tx.$executeRawUnsafe(statement);
      expect(
        await tx.$queryRaw`SELECT * FROM vf_contratos ORDER BY id`,
      ).toEqual(before);
      expect(await tx.$queryRaw`SELECT * FROM vf_auditorias`).toEqual(audits);
      expect(await tx.$queryRaw`SELECT * FROM vf_permissoes`).toEqual([
        { id: 3, codigo: "licitacoes.contratos.visualizar" },
      ]);
      expect(await tx.$queryRaw`SELECT * FROM vf_perfis_permissoes`).toEqual([
        { perfil_id: 1, permissao_id: 3 },
      ]);
      expect(
        await tx.$queryRaw`SELECT to_regclass('pg_temp.vf_faixas_vigencia')::text AS tabela`,
      ).toEqual([{ tabela: null }]);
    });
  });

  it("não mantém a tabela nem o campo obsoletos no schema de teste", async () => {
    expect(
      await prismaTest.$queryRaw`SELECT table_name FROM information_schema.tables WHERE table_schema = 'test' AND table_name = 'faixas_vigencia'`,
    ).toEqual([]);
    expect(
      await prismaTest.$queryRaw`SELECT column_name FROM information_schema.columns WHERE table_schema = 'test' AND table_name = 'contratos' AND column_name = 'nv_alerta'`,
    ).toEqual([]);
    expect(
      await prismaTest.permissao.count({
        where: {
          codigo: {
            in: [
              "licitacoes.configuracoes_vigencia.visualizar",
              "licitacoes.configuracoes_vigencia.editar",
            ],
          },
        },
      }),
    ).toBe(0);
  });
});
