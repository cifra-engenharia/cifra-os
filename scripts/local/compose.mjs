import { spawnSync } from "node:child_process";
const actions = {
  up: ["up", "-d", "--wait"],
  stop: ["stop"],
  status: ["ps"],
  logs: ["logs", "--tail", "60"],
};
const action = actions[process.argv[2]];
if (!action) {
  console.error("Use up, stop, status ou logs.");
  process.exit(1);
}
const result = spawnSync(
  "docker",
  [
    "compose",
    "--env-file",
    ".env.docker.local",
    "-f",
    "infra/local/compose.yaml",
    ...action,
  ],
  { stdio: "inherit" },
);
process.exitCode = result.status ?? 1;
if (process.argv[2] === "up" && result.status === 0) {
  let healthy = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      healthy = (
        await fetch("http://127.0.0.1:55321/auth/v1/health", {
          signal: AbortSignal.timeout(2000),
        })
      ).ok;
    } catch {}
    if (healthy) break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (!healthy) {
    console.error("Auth local não ficou pronto. Confira npm run local:logs.");
    process.exitCode = 1;
  }
}
