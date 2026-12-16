import { describe, expect, it } from "vitest";
import {
  applicationDatabase,
  localDatabaseUrl,
  requireMigrationApproval,
} from "./environment";

describe("isolamento de ambientes", () => {
  const localBuild = {
    NODE_ENV: "production",
    LOCAL_BUILD: "1",
    DATABASE_SCHEMA: "dev",
    DATABASE_URL:
      "postgresql://user:synthetic@127.0.0.1:55322/postgres?schema=dev",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:55321",
  };
  it("permite build otimizado explicitamente local com schema dev", () => {
    expect(applicationDatabase(localBuild).schema).toBe("dev");
  });
  it.each([
    { LOCAL_BUILD: undefined },
    { LOCAL_BUILD: "true" },
    { VERCEL: "1" },
    { DATABASE_SCHEMA: "public" },
    {
      DATABASE_URL:
        "postgresql://user:synthetic@remote.example/postgres?schema=dev",
    },
    { DATABASE_URL: localBuild.DATABASE_URL + "&host=remote.example" },
    {
      DATABASE_URL: localBuild.DATABASE_URL.replace(
        "schema=dev",
        "schema=public",
      ),
    },
    { NEXT_PUBLIC_SUPABASE_URL: "https://remote.example" },
  ])("recusa build local com destino ou contexto inválido: %j", (change) => {
    expect(() => applicationDatabase({ ...localBuild, ...change })).toThrow();
  });
  it.each(["dev", "test"] as const)(
    "rejeita query que altera a conexão local em %s",
    (schema) => {
      const url = `postgresql://user:synthetic@127.0.0.1:55322/postgres?schema=${schema}`;
      for (const suffix of [
        "&host=db.example.test",
        "&%68ost=db.example.test",
        "&hostaddr=192.0.2.1",
        "&port=5432",
        "&user=remote-role",
        "&password=other",
        "&dbname=other",
        "&options=-c%20search_path%3Dpublic",
        `&schema=${schema}`,
        "&schema=public",
      ]) {
        expect(() => localDatabaseUrl(url + suffix, schema)).toThrow();
      }
    },
  );
  it("permite dev somente com banco e Auth locais", () => {
    expect(
      applicationDatabase({
        NODE_ENV: "development",
        DATABASE_SCHEMA: "dev",
        DATABASE_URL: "postgresql://user:password@127.0.0.1:55322/postgres",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:55321",
      }).schema,
    ).toBe("dev");
  });
  it("impede dev de cair silenciosamente em public", () => {
    expect(() =>
      applicationDatabase({
        NODE_ENV: "development",
        DATABASE_URL: "postgresql://user:password@localhost/db",
      }),
    ).toThrow();
  });
  it("rejeita banco ou Auth remotos em dev sem expor credenciais", () => {
    expect(() =>
      localDatabaseUrl("postgresql://user:secret@remote.example/db", "dev"),
    ).toThrow("local");
    expect(() =>
      applicationDatabase({
        NODE_ENV: "development",
        DATABASE_SCHEMA: "dev",
        DATABASE_URL: "postgresql://user:password@localhost/db",
        NEXT_PUBLIC_SUPABASE_URL: "https://remote.example",
      }),
    ).toThrow("local");
  });
  it("rejeita schema divergente e identificadores arbitrários", () => {
    expect(() =>
      localDatabaseUrl("postgresql://localhost/db?schema=public", "test"),
    ).toThrow();
    expect(() =>
      applicationDatabase({
        DATABASE_SCHEMA: "dev; DROP",
        DATABASE_URL: "postgresql://localhost/db",
      }),
    ).toThrow();
  });
  it("preserva public em produção e impede dev em produção", () => {
    expect(
      applicationDatabase({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://user:password@remote.example/db",
      }).schema,
    ).toBe("public");
    expect(() =>
      applicationDatabase({
        NODE_ENV: "production",
        DATABASE_SCHEMA: "dev",
        DATABASE_URL: "postgresql://localhost/db",
      }),
    ).toThrow();
  });
  it("exige pooler de transação para a URL Supabase da aplicação em produção", () => {
    const env = {
      NODE_ENV: "production",
      DATABASE_URL:
        "postgresql://user:synthetic@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require",
    };
    expect(() => applicationDatabase(env)).toThrow("6543");
    expect(() =>
      applicationDatabase({
        ...env,
        DATABASE_URL:
          env.DATABASE_URL.replace(":5432/", ":6543/") + "&port=5432",
      }),
    ).toThrow("6543");
    expect(
      applicationDatabase({
        ...env,
        DATABASE_URL: env.DATABASE_URL.replace(":5432/", ":6543/"),
      }).schema,
    ).toBe("public");
  });
  it("aceita a confirmação explícita sem identificador de entrega", () => {
    expect(() => requireMigrationApproval(["--approved"])).not.toThrow();
  });
  it("bloqueia confirmação ausente, inválida ou ambígua", () => {
    for (const args of [
      [],
      ["--approved-issue=DAN-74"],
      ["--approved=false"],
      ["--approved", "--dry-run"],
    ]) {
      expect(() => requireMigrationApproval(args)).toThrow("--approved");
    }
  });
});
