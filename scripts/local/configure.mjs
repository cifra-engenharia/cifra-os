import { writeFileSync } from "node:fs";
import { randomBytes, createHmac } from "node:crypto";
import { readEnvironment } from "../environment.mjs";
import { serialize } from "../consolidate-env.mjs";
import { databaseSettings, validateDockerSettings } from "./config.mjs";

const values = readEnvironment();
const dev = Object.fromEntries(
  Object.entries(values)
    .filter(([key]) => key.startsWith("DEV_"))
    .map(([key, value]) => [key.slice(4), value]),
);
const save = (updates) => {
  for (const [key, value] of Object.entries(updates))
    values["DEV_" + key] = value;
};
try {
  const test = { ...values, POSTGRES_PASSWORD: dev.POSTGRES_PASSWORD };
  const { password, url } = databaseSettings(test);
  const local = dev;
  local.POSTGRES_PASSWORD ??= password;
  if (local.POSTGRES_PASSWORD !== password)
    throw new Error(
      "Credenciais locais divergem; preserve o volume e confira a configuração.",
    );
  local.AUTH_DB_PASSWORD ??= randomBytes(32).toString("hex");
  local.JWT_SECRET ??= randomBytes(48).toString("hex");
  local.AUTH_DATABASE_URL ??= `postgresql://cifra_auth:${encodeURIComponent(local.AUTH_DB_PASSWORD)}@db:5432/cifra_auth?search_path=auth`;
  const jwt = (role) => {
    const part = (value) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const message = `${part({ alg: "HS256", typ: "JWT" })}.${part({ role, iss: "supabase", iat: 1700000000, exp: 2200000000 })}`;
    return `${message}.${createHmac("sha256", local.JWT_SECRET).update(message).digest("base64url")}`;
  };
  save(local);

  url.searchParams.set("schema", "dev");
  const defaults = {
    DATABASE_SCHEMA: "dev",
    DATABASE_URL: url.toString(),
    DIRECT_URL: url.toString(),
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:55321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: jwt("anon"),
    SUPABASE_SECRET_KEY: jwt("service_role"),
    APP_URL: "http://127.0.0.1:3100",
    NOTIFICACOES_EMAIL_ATIVO: "false",
    NOTIFICACOES_SMTP_HOST: "",
    NOTIFICACOES_SMTP_USER: "",
    NOTIFICACOES_SMTP_PASS: "",
    NOTIFICACOES_SMTP_FROM: "",
  };
  for (const [key, value] of Object.entries(defaults)) dev[key] ??= value;
  for (const key of [
    "AUTH_RATE_LIMIT_HMAC_SECRET",
    "AUTH_REGISTRATION_STEP_SECRET",
    "AUTH_TEMPORARY_PASSWORD_HMAC_SECRET",
  ])
    dev[key] ??= randomBytes(32).toString("base64");
  dev.NOTIFICACOES_PROCESSAMENTO_SECRET ??= randomBytes(32).toString("hex");
  dev.SECRETS_ACTIVE_KEY_VERSION ??= "v1";
  dev.SECRETS_MASTER_KEYS ??= JSON.stringify({
    [dev.SECRETS_ACTIVE_KEY_VERSION]: randomBytes(32).toString("base64"),
  });
  save(dev);
  const accounts = dev;
  accounts.LOCAL_ADMIN_EMAIL ??= "admin.local@cifraengenharia.com.br";
  accounts.LOCAL_REGULAR_EMAIL ??= "regular.local@cifraengenharia.com.br";
  accounts.LOCAL_ADMIN_PASSWORD ??= `Aa1!${randomBytes(20).toString("base64url")}`;
  accounts.LOCAL_REGULAR_PASSWORD ??= `Aa1!${randomBytes(20).toString("base64url")}`;
  save(accounts);
  validateDockerSettings(dev);
  writeFileSync(".env", serialize(values), { mode: 0o600 });
  console.log(
    "Configuração local preparada. Credenciais DEV_LOCAL_* em .env (não versionado).",
  );
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Falha na configuração local.",
  );
  process.exitCode = 1;
}
