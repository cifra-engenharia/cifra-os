import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { loadEnvironment } from "../scripts/environment.mjs";
import { requireMigrationApproval } from "../src/core/database/environment";

try {
  requireMigrationApproval(process.argv.slice(2));
  loadEnvironment("prod");
  const url = new URL(process.env.DIRECT_URL ?? "");
  if (url.searchParams.get("schema") !== "public")
    throw new Error("DIRECT_URL deve declarar schema=public.");
  console.log(
    "Aplicando todas as migrations pendentes em public. A aprovação deve abranger todas elas.",
  );
  const child = spawnSync(
    process.execPath,
    [
      resolve("node_modules/prisma/build/index.js"),
      "migrate",
      "deploy",
      "--config",
      "prisma.config.ts",
    ],
    { stdio: "inherit", env: process.env },
  );
  process.exitCode = child.status ?? 1;
} catch {
  console.error(
    "Deploy não iniciado. Confira PROD_DIRECT_URL com schema=public e use apenas --approved após autorização específica e revisão do checklist.",
  );
  process.exitCode = 1;
}
