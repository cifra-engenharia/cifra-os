import "server-only";
import { connect, type TLSSocket } from "node:tls";
import { createTransport } from "nodemailer";
import { z } from "zod";
import type { Validation } from "./smtp-secret.service";

export function authenticationRejected(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const code = Object.getOwnPropertyDescriptor(error, "responseCode")?.value;
  const command = Object.getOwnPropertyDescriptor(error, "command")?.value;
  return (
    typeof command === "string" && /^AUTH(?:\s|$)/.test(command) && code === 535
  );
}

/** TLS and authentication only; never sends a message or exposes provider errors. */
export function validateSmtpPassword(
  pass: string,
  env: Record<string, string | undefined> = process.env,
): Promise<Validation> {
  const config = z.object({ host: z.hostname(), user: z.email() }).safeParse({
    host: env.NOTIFICACOES_SMTP_HOST,
    user: env.NOTIFICACOES_SMTP_USER,
  });
  if (!config.success) return Promise.resolve("INCONCLUSIVA");
  return new Promise((resolve) => {
    let socket: TLSSocket | undefined;
    let finished = false;
    const transport = createTransport({
      host: config.data.host,
      port: 465,
      secure: true,
      pool: false,
      auth: { user: config.data.user, pass },
      forceAuth: true,
      logger: false,
      debug: false,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 10_000,
      tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" },
      getSocket: (_options, callback) => {
        if (finished) {
          callback(new Error("Validação encerrada."));
          return;
        }
        let handedOff = false;
        socket = connect({
          host: config.data.host,
          port: 465,
          servername: config.data.host,
          rejectUnauthorized: true,
          minVersion: "TLSv1.2",
        });
        socket.once("error", (error) => {
          if (!handedOff && !finished) {
            handedOff = true;
            callback(error);
          }
        });
        socket.once("secureConnect", () => {
          if (finished || handedOff) {
            socket?.destroy();
            return;
          }
          handedOff = true;
          callback(null, { connection: socket!, secured: true });
        });
      },
    });
    const finish = (result: Validation) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket?.destroy();
      transport.close();
      resolve(result);
    };
    const timer = setTimeout(() => finish("INCONCLUSIVA"), 10_000);
    try {
      void transport.verify().then(
        () => finish("VALIDA"),
        (error) =>
          finish(authenticationRejected(error) ? "INVALIDA" : "INCONCLUSIVA"),
      );
    } catch {
      finish("INCONCLUSIVA");
    }
  });
}
