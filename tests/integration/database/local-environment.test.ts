import { afterAll, expect, it } from "vitest";
import { Client } from "pg";
import { localDatabaseUrl } from "@/core/database/environment";

const client = new Client({
  connectionString: localDatabaseUrl(process.env.TEST_DATABASE_URL, "test"),
  options: "-c search_path=test",
});
afterAll(() => client.end());

it("carrega somente TEST e consulta o Docker sem modificar dados", async () => {
  expect(process.env.DATABASE_URL).toBeUndefined();
  expect(process.env.SUPABASE_SECRET_KEY).toBeUndefined();
  expect(process.env.PROD_DATABASE_URL).toBeUndefined();
  await client.connect();
  await client.query("BEGIN READ ONLY");
  try {
    const result = await client.query(
      "SELECT current_database() AS database, current_schema() AS schema, to_regclass('test._prisma_migrations') IS NOT NULL AS migrated",
    );
    expect(result.rows[0]).toEqual({
      database: "postgres",
      schema: "test",
      migrated: true,
    });
  } finally {
    await client.query("ROLLBACK");
  }
});
