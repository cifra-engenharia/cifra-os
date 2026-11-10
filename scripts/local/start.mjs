import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

export async function ensureDocker({
  run = spawnSync,
  platform = process.platform,
  exists = existsSync,
  pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  attempts = 90,
} = {}) {
  const ready = () =>
    run("docker", ["info", "--format", "{{.ServerVersion}}"], {
      stdio: "ignore",
      timeout: 5000,
    }).status === 0;
  if (ready()) return;
  const executable = join(
    process.env.ProgramFiles || "C:\\Program Files",
    "Docker",
    "Docker",
    "Docker Desktop.exe",
  );
  if (platform !== "win32" || !exists(executable))
    throw new Error("Inicie o Docker Desktop e execute npm run dev novamente.");
  console.log("Iniciando Docker Desktop; aguardando o serviço local...");
  const started = run(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "Start-Process -FilePath $env:CIFRA_DOCKER_DESKTOP -WindowStyle Hidden",
    ],
    {
      stdio: "ignore",
      env: { ...process.env, CIFRA_DOCKER_DESKTOP: executable },
    },
  );
  if (started.status !== 0)
    throw new Error("Não foi possível iniciar Docker Desktop.");
  for (let attempt = 0; attempt < attempts; attempt++) {
    await pause(2000);
    if (ready()) return;
  }
  throw new Error(
    "Docker não ficou disponível. Confira o Docker Desktop e tente novamente.",
  );
}

export async function startLocal() {
  await ensureDocker();
  const result = spawnSync(
    process.execPath,
    ["scripts/local/compose.mjs", "up"],
    { stdio: "inherit" },
  );
  if (result.status !== 0)
    throw new Error("Serviços locais indisponíveis; aplicação não iniciada.");
}
