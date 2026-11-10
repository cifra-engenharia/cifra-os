import { spawn } from "node:child_process";
import { loadEnvironment } from "./environment.mjs";

try {
  const command = process.argv[2];
  if (!["dev", "build", "start"].includes(command))
    throw new Error("Comando inválido.");
  const env = loadEnvironment(command === "dev" ? "dev" : "prod");
  if (command === "dev") {
    const { startLocal } = await import("./local/start.mjs");
    await startLocal();
    console.log("Desenvolvimento local: http://127.0.0.1:3100 (Docker / dev).");
  }
  const child = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      command,
      ...(command === "dev"
        ? ["--hostname", "127.0.0.1", "--port", "3101"]
        : []),
      ...process.argv.slice(3),
    ],
    { stdio: "inherit", env },
  );
  child.on("error", () => {
    console.error("Falha ao iniciar Next.");
    process.exitCode = 1;
  });
  child.on("exit", (code) => {
    process.exitCode = code ?? 1;
  });
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () => child.kill(signal));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
