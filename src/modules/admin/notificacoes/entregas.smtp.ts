import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { connect, type TLSSocket } from "node:tls";
import { createTransport } from "nodemailer";
import { CIFRA_LOGO_CID, renderEmailInstitucional } from "./entregas.template";
import type {
  MensagemEntrega,
  ResultadoSMTP,
  TransporteEmail,
} from "./entregas.service";

// Only explicit negative SMTP replies prove non-acceptance. Network errors,
// including timeouts after DATA, never qualify for automatic retry.
export function classificarErroSMTP(error: unknown): ResultadoSMTP {
  if (!error || typeof error !== "object") return "INCERTA";
  const code = Object.getOwnPropertyDescriptor(error, "responseCode")?.value;
  if (typeof code !== "number" || !Number.isInteger(code)) return "INCERTA";
  if (code >= 400 && code < 500) return "TEMPORARIA";
  if (code >= 500 && code < 600) return "DEFINITIVA";
  return "INCERTA";
}

type SMTPConfig = { host: string; user: string; pass: string; from: string };
export class NodemailerEmailTransport implements TransporteEmail {
  private readonly logo: Buffer;

  constructor(
    private readonly config: SMTPConfig,
    private readonly appUrl: string,
  ) {
    // Load the trusted asset before any delivery is claimed, never from message input.
    this.logo = readFileSync(
      join(process.cwd(), "public/images/logo-cifra-transparent.png"),
    );
  }

  enviar(item: MensagemEntrega): Promise<ResultadoSMTP> {
    return new Promise((resolve) => {
      let socket: TLSSocket | undefined;
      let finished = false;
      const transport = createTransport({
        host: this.config.host,
        port: 465,
        secure: true,
        pool: false,
        auth: { user: this.config.user, pass: this.config.pass },
        logger: false,
        debug: false,
        disableFileAccess: true,
        disableUrlAccess: true,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 10_000,
        tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" },
        // Own the socket: transporter.close() alone does not abort a non-pool send.
        getSocket: (_options, callback) => {
          if (finished) {
            callback(new Error("Envio encerrado."));
            return;
          }
          let handedOff = false;
          socket = connect({
            host: this.config.host,
            port: 465,
            servername: this.config.host,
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
      const complete = (result: ResultadoSMTP) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        socket?.destroy();
        transport.close();
        resolve(result);
      };
      const timer = setTimeout(() => complete("INCERTA"), 10_000);
      void transport
        .sendMail({
          from: this.config.from,
          to: { address: item.email, name: "" },
          envelope: { from: this.config.from, to: [item.email] },
          subject: item.titulo,
          text: item.conteudo,
          html: renderEmailInstitucional({ ...item, appUrl: this.appUrl }),
          attachments: [
            {
              filename: "cifra-os.png",
              content: this.logo,
              contentType: "image/png",
              contentDisposition: "inline",
              cid: CIFRA_LOGO_CID,
            },
          ],
          messageId: `<${item.id}@${this.config.from.split("@")[1]}>`,
        })
        .then(
          (info) =>
            complete(
              info.accepted.length === 1 && info.rejected.length === 0
                ? "ACEITA"
                : "INCERTA",
            ),
          (error) => complete(classificarErroSMTP(error)),
        );
    });
  }
}
