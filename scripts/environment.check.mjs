import test from "node:test";
import assert from "node:assert/strict";
import { selectEnvironment } from "./environment.mjs";
import { serialize } from "./consolidate-env.mjs";
import { parse } from "dotenv";

test("serialization preserves literal escapes, quotes and dollar signs", () => {
  for (const value of [
    "quote'with\\n-literal",
    "both'\"with\\r-literal",
    "$quoted-value",
    "line\nbreak",
  ]) {
    assert.equal(
      parse(serialize({ PROD_NOTIFICACOES_SMTP_PASS: value }))
        .PROD_NOTIFICACOES_SMTP_PASS,
      value,
    );
  }
  assert.throws(
    () => serialize({ PROD_NOTIFICACOES_SMTP_PASS: "single'and`backtick\\n" }),
    /não serializável/,
  );
});

const dev = {
  DEV_DATABASE_URL:
    "postgresql://postgres:local@127.0.0.1:55322/postgres?schema=dev",
  DEV_DIRECT_URL:
    "postgresql://postgres:local@127.0.0.1:55322/postgres?schema=dev",
  DEV_DATABASE_SCHEMA: "dev",
  DEV_NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:55321",
  DEV_NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-public",
  DEV_SUPABASE_SECRET_KEY: "local-secret",
};
test("dev selects local values and removes production and inherited credentials", () => {
  const result = selectEnvironment(
    "dev",
    { ...dev, PROD_SUPABASE_SECRET_KEY: "remote" },
    {
      PATH: "system",
      SUPABASE_SECRET_KEY: "remote",
      NOTIFICACOES_SMTP_PASS: "remote",
    },
  );
  assert.equal(result.SUPABASE_SECRET_KEY, "local-secret");
  assert.equal(result.PATH, "system");
  assert.equal(result.PROD_SUPABASE_SECRET_KEY, undefined);
  assert.equal(result.NOTIFICACOES_SMTP_PASS, undefined);
});
test("missing dev value never falls back to production or inherited values", () => {
  assert.throws(() =>
    selectEnvironment(
      "dev",
      { ...dev, DEV_DATABASE_URL: "", PROD_DATABASE_URL: dev.DEV_DATABASE_URL },
      { DATABASE_URL: dev.DEV_DATABASE_URL },
    ),
  );
});
test("rejects remote dev endpoints and URL parameter overrides", () => {
  for (const change of [
    {
      DEV_DATABASE_URL:
        "postgresql://postgres:secret@remote.example/postgres?schema=dev",
    },
    { DEV_DIRECT_URL: dev.DEV_DIRECT_URL + "&host=remote.example" },
    { DEV_NEXT_PUBLIC_SUPABASE_URL: "https://remote.example" },
  ])
    assert.throws(() => selectEnvironment("dev", { ...dev, ...change }));
});
test("tests use only local test schema", () => {
  const values = {
    TEST_DATABASE_URL: dev.DEV_DATABASE_URL.replace(
      "schema=dev",
      "schema=test",
    ),
    TEST_DIRECT_URL: dev.DEV_DIRECT_URL.replace("schema=dev", "schema=test"),
  };
  assert.equal(
    selectEnvironment("test", values).TEST_DATABASE_URL,
    values.TEST_DATABASE_URL,
  );
  assert.throws(() =>
    selectEnvironment("test", {
      ...values,
      TEST_DATABASE_URL: dev.DEV_DATABASE_URL,
    }),
  );
});
test("production selects actual PROD values without connecting", () => {
  const result = selectEnvironment("prod", {
    PROD_DIRECT_URL:
      "postgresql://user:secret@remote.example/postgres?schema=public",
    PROD_DATABASE_SCHEMA: "public",
  });
  assert.equal(result.DATABASE_SCHEMA, "public");
  assert.match(result.DIRECT_URL, /remote.example/);
  assert.equal(result.PROD_DIRECT_URL, undefined);
});
