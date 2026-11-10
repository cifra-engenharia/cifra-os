import { existsSync, readFileSync } from "node:fs";
import { parse } from "dotenv";

const managed =
  /^(DEV_|PROD_|TEST_|DATABASE_|DIRECT_URL$|SHADOW_DATABASE_URL$|NEXT_PUBLIC_|SUPABASE_|APP_URL$|AUTH_|NOTIFICACOES_|SECRETS_|POSTGRES_|JWT_SECRET$|LOCAL_)/;

export function readEnvironment() {
  if (
    [
      ".env.local",
      ".env.development",
      ".env.development.local",
      ".env.production",
      ".env.production.local",
      ".env.test",
      ".env.test.local",
    ].some(existsSync)
  )
    throw new Error(
      "Configuração legada encontrada. Consolide os arquivos antes de iniciar.",
    );
  if (!existsSync(".env"))
    throw new Error("Configure o arquivo .env primeiro.");
  const values = parse(readFileSync(".env"));
  if (Object.keys(values).some((key) => !/^(DEV_|TEST_|PROD_)/.test(key)))
    throw new Error("Use somente prefixos DEV_, TEST_ e PROD_ no .env.");
  return values;
}

function localDatabase(value, schema) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Configure a conexão local no .env.");
  }
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    url.port !== "55322" ||
    url.pathname !== "/postgres" ||
    url.searchParams.get("schema") !== schema ||
    url.searchParams.getAll("schema").length !== 1 ||
    [...url.searchParams.keys()].some((key) => key !== "schema")
  ) {
    throw new Error(
      `Exigida conexão ao Docker local, porta 55322, schema ${schema}.`,
    );
  }
}

export function selectEnvironment(mode, values, inherited = {}) {
  if (!["dev", "test", "prod"].includes(mode))
    throw new Error("Ambiente inválido.");
  const result = Object.fromEntries(
    Object.entries(inherited).filter(([key]) => !managed.test(key)),
  );
  const prefix = mode.toUpperCase() + "_";
  for (const [key, value] of Object.entries(values)) {
    if (key.startsWith(prefix))
      result[mode === "test" ? key : key.slice(prefix.length)] = value;
  }
  if (mode === "dev") {
    localDatabase(result.DATABASE_URL, "dev");
    localDatabase(result.DIRECT_URL, "dev");
    let auth;
    try {
      auth = new URL(result.NEXT_PUBLIC_SUPABASE_URL);
    } catch {
      throw new Error("Configure Auth local no .env.");
    }
    if (
      !["localhost", "127.0.0.1", "[::1]"].includes(auth.hostname) ||
      !["http:", "https:"].includes(auth.protocol) ||
      auth.username ||
      auth.password ||
      result.DATABASE_SCHEMA !== "dev" ||
      !result.SUPABASE_SECRET_KEY ||
      !result.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    )
      throw new Error("Desenvolvimento exige banco e Auth locais completos.");
  }
  if (mode === "test") {
    localDatabase(result.TEST_DATABASE_URL, "test");
    localDatabase(result.TEST_DIRECT_URL, "test");
  }
  return result;
}

export function loadEnvironment(mode) {
  // Hosted builds already receive the existing unprefixed deployment variables.
  // Local commands always use the explicit sections of .env.
  if (mode === "prod" && !existsSync(".env")) return { ...process.env };
  const selected = selectEnvironment(mode, readEnvironment(), process.env);
  for (const key of Object.keys(process.env))
    if (managed.test(key)) delete process.env[key];
  Object.assign(process.env, selected);
  return selected;
}
