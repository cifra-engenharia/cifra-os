import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { loadEnvironment } from "../scripts/environment.mjs";
import { approvedIssue } from "../src/core/database/environment";

try {
  const issue = approvedIssue(process.argv.slice(2));
  loadEnvironment("prod");
  const url = new URL(process.env.DIRECT_URL ?? "");
  if (url.searchParams.get("schema") !== "public")
    throw new Error("DIRECT_URL deve declarar schema=public.");
  console.log(
    `Aplicando migrations pendentes em public para ${issue}. A aprovação deve abranger todas elas.`,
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
    "Deploy não iniciado. Exige .env com PROD_DIRECT_URL schema=public e --approved-issue=ID-123 após aprovação humana e checklist.",
  );
  process.exitCode = 1;
}
