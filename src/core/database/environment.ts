type Environment = Record<string, string | undefined>;

function localUrl(value: string | undefined): URL {
  let url: URL;
  try {
    url = new URL(value ?? "");
  } catch {
    throw new Error(
      "Configure uma URL local válida, sem reutilizar credenciais remotas.",
    );
  }
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("Este ambiente exige conexão local ao Docker.");
  }
  return url;
}

export function localDatabaseUrl(
  value: string | undefined,
  schema: "dev" | "test",
) {
  const url = localUrl(value);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("Configure uma URL PostgreSQL local.");
  }
  // pg allows query parameters to override the URL authority (including host).
  // Local connections only need schema; reject overrides before reaching pg.
  if (
    [...url.searchParams.keys()].some((key) => key !== "schema") ||
    url.searchParams.getAll("schema").length > 1
  ) {
    throw new Error(
      "URL local aceita somente o parâmetro schema, sem repetições.",
    );
  }
  const configuredSchema = url.searchParams.get("schema");
  if (configuredSchema && configuredSchema !== schema) {
    throw new Error("Schema da URL diverge do ambiente selecionado.");
  }
  url.searchParams.set("schema", schema);
  return url.toString();
}

export function applicationDatabase(env: Environment) {
  const schema = env.DATABASE_SCHEMA ?? "public";
  const localBuild = env.LOCAL_BUILD === "1";
  if (localBuild && (env.VERCEL || schema !== "dev")) {
    throw new Error(
      "Build local exige schema dev e não é permitido na Vercel.",
    );
  }
  if (schema !== "dev" && schema !== "public") {
    throw new Error("DATABASE_SCHEMA deve ser dev ou public.");
  }
  if (env.NODE_ENV === "development" && schema !== "dev") {
    throw new Error("Desenvolvimento exige DEV_DATABASE_SCHEMA=dev em .env.");
  }
  if (env.NODE_ENV === "production" && schema !== "public" && !localBuild) {
    throw new Error("Produção exige DATABASE_SCHEMA=public.");
  }
  if (!env.DATABASE_URL) throw new Error("DATABASE_URL não foi definida.");
  if (schema === "dev") {
    const authUrl = localUrl(env.NEXT_PUBLIC_SUPABASE_URL);
    if (!["http:", "https:"].includes(authUrl.protocol))
      throw new Error("Configure Auth local HTTP(S).");
    return {
      schema,
      connectionString: localDatabaseUrl(env.DATABASE_URL, "dev"),
    };
  }
  const url = new URL(env.DATABASE_URL);
  if (
    env.NODE_ENV === "production" &&
    url.hostname.endsWith(".pooler.supabase.com") &&
    (url.port !== "6543" || url.searchParams.has("port"))
  ) {
    throw new Error(
      "DATABASE_URL da aplicação exige o pooler de transação Supabase na porta 6543.",
    );
  }
  if (
    url.searchParams.has("schema") &&
    url.searchParams.get("schema") !== "public"
  ) {
    throw new Error("DATABASE_URL deve apontar para public.");
  }
  return { schema, connectionString: env.DATABASE_URL };
}

export function approvedIssue(args: string[]) {
  const issue = args
    .find((arg) => arg.startsWith("--approved-issue="))
    ?.split("=")[1];
  if (!issue || !/^[A-Z][A-Z0-9]*-\d+$/.test(issue)) {
    throw new Error(
      "Após aprovação humana, informe --approved-issue=ID-123. Revise todas as migrations pendentes e o checklist antes de aplicar em public.",
    );
  }
  return issue;
}
