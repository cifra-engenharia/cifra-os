import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  copyFileSync,
  readdirSync,
  renameSync,
} from "node:fs";
import { resolve, dirname, sep } from "node:path";
import { parse } from "dotenv";
import { selectEnvironment } from "./environment.mjs";

// Explicit one-time migration. Never logs values or connects to a service.
export function serialize(values) {
  return (
    Object.entries(values)
      .map(([key, value]) => {
        const quote = ["'", "`", '"'].find(
          (q) =>
            !value.includes(q) &&
            parse(`${key}=${q}${value}${q}`)[key] === value,
        );
        if (!quote)
          throw new Error(
            "Valor não serializável; arquivos originais preservados.",
          );
        return `${key}=${quote}${value}${quote}`;
      })
      .join("\n") + "\n"
  );
}

export function consolidate(root = process.cwd()) {
  const read = (name) =>
    existsSync(resolve(root, name))
      ? parse(readFileSync(resolve(root, name)))
      : {};
  const base = read(".env");
  if (base.DEV_DATABASE_URL || base.PROD_DATABASE_URL)
    throw new Error(".env já consolidado; nenhuma alteração realizada.");
  const prod = { ...base, ...read(".env.local") };
  const dev = {
    ...read(".env.development.local"),
    ...read(".env.docker.local"),
    ...read(".env.docker-accounts.local"),
  };
  const test = Object.fromEntries(
    Object.entries(read(".env.test.local")).filter(([key]) =>
      key.startsWith("TEST_"),
    ),
  );
  const prefixed = (values, prefix) =>
    Object.fromEntries(
      Object.entries(values)
        .filter(([key]) => !key.startsWith("TEST_"))
        .map(([key, value]) => [prefix + key, value]),
    );
  const values = {
    ...prefixed(dev, "DEV_"),
    ...test,
    ...prefixed(prod, "PROD_"),
  };
  selectEnvironment("dev", values);
  selectEnvironment("test", values);
  const content =
    "# DEV — Docker local\n" +
    serialize(prefixed(dev, "DEV_")) +
    "\n# TESTES — Docker local, schema test\n" +
    serialize(test) +
    "\n# PROD — valores reais, uso somente por comandos explícitos\n" +
    serialize(prefixed(prod, "PROD_"));
  if (JSON.stringify(parse(content)) !== JSON.stringify(values))
    throw new Error("Falha na conferência; originais preservados.");
  const backup = resolve(
    root,
    ".local-secrets-backup",
    new Date().toISOString().replaceAll(":", "-"),
  );
  mkdirSync(backup, { recursive: true });
  const files = readdirSync(root).filter(
    (name) => name.startsWith(".env") && name !== ".env.example",
  );
  for (const name of files)
    copyFileSync(resolve(root, name), resolve(backup, name));
  writeFileSync(resolve(root, ".env"), content, { mode: 0o600 });
  for (const name of files.filter((name) => name !== ".env")) {
    const source = resolve(root, name),
      destination = resolve(backup, "archived", name);
    if (
      !source.startsWith(resolve(root) + sep) ||
      !destination.startsWith(backup + sep)
    )
      throw new Error("Destino de arquivo inválido.");
    mkdirSync(dirname(destination), { recursive: true });
    renameSync(source, destination);
  }
  console.log(
    "Configuração consolidada e conferida sem exibir credenciais. Originais preservados em .local-secrets-backup (ignorado pelo Git).",
  );
}
