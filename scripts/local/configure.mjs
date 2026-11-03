import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { randomBytes, createHmac } from "node:crypto";
import { parse } from "dotenv";
import { databaseSettings } from "./config.mjs";

const read = (file) => (existsSync(file) ? parse(readFileSync(file)) : {});
const save = (file, values) => {
  if (Object.values(values).some((value) => /[\r\n']/.test(value)))
    throw new Error(
      "Configuração local contém caractere não suportado: apóstrofo ou quebra de linha.",
    );
  // Preserve the original configuration once, in an ignored local file.
  if (existsSync(file) && !existsSync(`${file}.before-docker`))
    copyFileSync(file, `${file}.before-docker`);
  writeFileSync(
    file,
    Object.entries(values)
      .map(([k, v]) => `${k}='${v}'`)
      .join("\n") + "\n",
    { mode: 0o600 },
  );
};
try {
  const test = read(".env.test.local");
  const { password, url } = databaseSettings(test);
  const local = read(".env.docker.local");
  local.POSTGRES_PASSWORD ??= password;
  if (local.POSTGRES_PASSWORD !== password)
    throw new Error(
      "Credenciais locais divergem; preserve o volume e confira a configuração.",
    );
  local.AUTH_DB_PASSWORD ??= randomBytes(32).toString("hex");
  local.JWT_SECRET ??= randomBytes(48).toString("hex");
  local.AUTH_DATABASE_URL = `postgresql://cifra_auth:${local.AUTH_DB_PASSWORD}@db:5432/cifra_auth?search_path=auth`;
  const jwt = (role) => {
    const part = (value) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const message = `${part({ alg: "HS256", typ: "JWT" })}.${part({ role, iss: "supabase", iat: 1700000000, exp: 2200000000 })}`;
    return `${message}.${createHmac("sha256", local.JWT_SECRET).update(message).digest("base64url")}`;
  };
  save(".env.docker.local", local);
  const dev = read(".env.development.local");
  url.searchParams.set("schema", "dev");
  Object.assign(dev, {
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
  });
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
  save(".env.development.local", dev);
  const accounts = read(".env.docker-accounts.local");
  accounts.LOCAL_ADMIN_EMAIL ??= "admin.local@cifraengenharia.com.br";
  accounts.LOCAL_REGULAR_EMAIL ??= "regular.local@cifraengenharia.com.br";
  accounts.LOCAL_ADMIN_PASSWORD ??= `Aa1!${randomBytes(20).toString("base64url")}`;
  accounts.LOCAL_REGULAR_PASSWORD ??= `Aa1!${randomBytes(20).toString("base64url")}`;
  save(".env.docker-accounts.local", accounts);
  console.log(
    "Configuração local preparada. Credenciais em .env.docker-accounts.local (não versionado).",
  );
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Falha na configuração local.",
  );
  process.exitCode = 1;
}
