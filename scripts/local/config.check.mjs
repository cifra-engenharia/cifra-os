import { test } from "node:test";
import assert from "node:assert/strict";
import { databaseSettings, validateDockerSettings } from "./config.mjs";

const url =
  "postgresql://postgres:local-only@127.0.0.1:55322/postgres?schema=test";
test("Docker refuses remote Auth databases, overrides and mismatched passwords", () => {
  const env = {
    DATABASE_URL: url.replace("schema=test", "schema=dev"),
    DIRECT_URL: url.replace("schema=test", "schema=dev"),
    POSTGRES_PASSWORD: "local-only",
    AUTH_DB_PASSWORD: "auth-local",
    AUTH_DATABASE_URL:
      "postgresql://cifra_auth:auth-local@db:5432/cifra_auth?search_path=auth",
    JWT_SECRET: "synthetic-local-secret",
  };
  assert.doesNotThrow(() => validateDockerSettings(env));
  for (const change of [
    {
      AUTH_DATABASE_URL: env.AUTH_DATABASE_URL.replace(
        "@db:",
        "@remote.example:",
      ),
    },
    { AUTH_DATABASE_URL: env.AUTH_DATABASE_URL + "&host=remote.example" },
    { AUTH_DATABASE_URL: env.AUTH_DATABASE_URL + "&search_path=public" },
    { AUTH_DB_PASSWORD: "different" },
    { POSTGRES_PASSWORD: "different" },
    { JWT_SECRET: "" },
  ])
    assert.throws(() => validateDockerSettings({ ...env, ...change }));
});
test("accepts matching local test connections", () => {
  assert.equal(
    databaseSettings({ TEST_DATABASE_URL: url, TEST_DIRECT_URL: url }).password,
    "local-only",
  );
});
test("rejects query overrides and duplicate schema in both local URLs", () => {
  for (const field of ["TEST_DATABASE_URL", "TEST_DIRECT_URL"]) {
    for (const suffix of [
      "&host=db.example.test",
      "&%68ost=db.example.test",
      "&hostaddr=192.0.2.1",
      "&port=5432",
      "&user=remote-role",
      "&password=other",
      "&dbname=other",
      "&options=-c%20search_path%3Dpublic",
      "&schema=public",
      "&schema=test",
    ]) {
      assert.throws(() =>
        databaseSettings({
          TEST_DATABASE_URL: url,
          TEST_DIRECT_URL: url,
          [field]: url + suffix,
        }),
      );
    }
  }
});
test("rejects remote, public, different database and missing password", () => {
  for (const invalid of [
    url.replace("127.0.0.1", "db.example.com"),
    url.replace("schema=test", "schema=public"),
    url.replace("/postgres?", "/other?"),
    url.replace(":local-only", ""),
    url.replace(":55322", ":5432"),
  ]) {
    assert.throws(() =>
      databaseSettings({
        TEST_DATABASE_URL: invalid,
        TEST_DIRECT_URL: invalid,
      }),
    );
  }
});
test("rejects mismatched credentials without exposing values", () => {
  assert.throws(
    () =>
      databaseSettings({
        TEST_DATABASE_URL: url,
        TEST_DIRECT_URL: url.replace("local-only", "different"),
      }),
    /divergem/,
  );
});
test("rejects characters unsafe for the local dotenv serialization", () => {
  for (const password of ["local%27secret", "local%0Asecret"]) {
    const invalid = url.replace("local-only", password);
    assert.throws(() =>
      databaseSettings({
        TEST_DATABASE_URL: invalid,
        TEST_DIRECT_URL: invalid,
      }),
    );
  }
});
