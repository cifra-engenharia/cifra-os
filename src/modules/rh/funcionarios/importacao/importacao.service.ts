import { createHmac, timingSafeEqual } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { consultar, gravar, transacao } from "./importacao.repository";
import { planejar } from "./planejar";
import { ErroImportacao, type Registro, type Relatorio } from "./tipos";

export async function importar(
  db: PrismaClient,
  rows: Registro[],
  ctx: {
    usuarioId: string;
    secret: Buffer;
    nome: string;
    token?: string;
    ignorarPrazoExperiencia?: boolean;
  },
): Promise<Relatorio> {
  const {
    usuarioId,
    secret,
    nome,
    token,
    ignorarPrazoExperiencia = false,
  } = ctx;
  const confirmar = token !== undefined;
  const expira = confirmar
    ? Number(token.split(".")[0])
    : Date.now() + 15 * 60000;
  const desatualizada = () =>
    new ErroImportacao(
      "A prévia expirou ou os dados mudaram. Revise o arquivo novamente.",
      409,
    );
  try {
    return await transacao(db, async (tx) => {
      const base = await consultar(tx, rows, confirmar);
      const { linhas, operacoes, encerrados } = planejar(
        rows,
        base,
        ignorarPrazoExperiencia,
      );
      const hash = createHmac("sha256", secret)
        .update("rh.importar.v1:")
        .update(
          JSON.stringify([
            usuarioId,
            nome,
            expira,
            ignorarPrazoExperiencia,
            rows,
            base.pessoas,
            base.ocupados,
            linhas,
          ]),
        )
        .digest("hex");
      const assinatura = expira + "." + hash;
      if (!confirmar)
        return { linhas, token: operacoes.length ? assinatura : undefined };
      if (
        !operacoes.length ||
        !Number.isSafeInteger(expira) ||
        Date.now() > expira ||
        Buffer.byteLength(token) !== assinatura.length ||
        !timingSafeEqual(Buffer.from(token), Buffer.from(assinatura))
      )
        throw desatualizada();
      const lote = await gravar(
        tx,
        operacoes,
        linhas,
        usuarioId,
        nome,
        encerrados,
      );
      return { linhas, lote };
    });
  } catch (e) {
    if (
      e instanceof Error &&
      "code" in e &&
      ["P2002", "P2025", "P2034"].includes(String(e.code))
    )
      throw desatualizada();
    throw e;
  }
}
