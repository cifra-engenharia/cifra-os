import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  privateApiJson,
  privateApiError,
} from "@/core/http/private-api-response";
import { getAuthRateLimitHmacSecret } from "@/core/config/env-server";
import { prisma } from "@/core/database/prisma";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { FUNCIONARIO_PERMISSIONS } from "@/modules/rh/funcionarios/funcionarios.permissions";
import { lerArquivo } from "@/modules/rh/funcionarios/importacao/arquivo";
import { importar } from "@/modules/rh/funcionarios/importacao/importacao.service";
import {
  ErroImportacao,
  limiteBytes,
  limiteMiB,
} from "@/modules/rh/funcionarios/importacao/tipos";

export async function GET(request: Request) {
  try {
    await requirePermission(FUNCIONARIO_PERMISSIONS.importar);
    const formato = new URL(request.url).searchParams.get("modelo");
    if (formato !== "xlsx" && formato !== "csv")
      return privateApiJson({ mensagem: "Modelo inválido." }, { status: 400 });
    const data =
      formato === "csv"
        ? await readFile(
            join(process.cwd(), "docs/modulos/rh/modelos/funcionarios.csv"),
          )
        : await readFile(
            join(process.cwd(), "docs/modulos/rh/modelos/funcionarios.xlsx"),
          );
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Disposition":
          'attachment; filename="funcionarios.' + formato + '"',
        "Content-Type":
          formato === "csv"
            ? "text/csv; charset=utf-8"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return privateApiError(e);
  }
}
async function conteudo(request: Request) {
  const excesso = () =>
    new ErroImportacao(`O limite é de ${limiteMiB} MiB.`, 413);
  if (Number(request.headers.get("content-length")) > limiteBytes)
    throw excesso();
  const reader = request.body?.getReader();
  if (!reader) throw new ErroImportacao("Selecione o arquivo.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limiteBytes) {
      await reader.cancel();
      throw excesso();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
export async function POST(request: Request) {
  let etapa = "autorizacao";
  try {
    const { usuarioId } = await requirePermission(
      FUNCIONARIO_PERMISSIONS.importar,
    );
    const fase = request.headers.get("X-Importacao");
    const token = request.headers.get("X-Previa") ?? undefined;
    if (!((fase === "previa" && !token) || (fase === "confirmar" && token)))
      throw new ErroImportacao("Revise o arquivo antes de confirmar.");
    let nome: string;
    try {
      nome = decodeURIComponent(request.headers.get("X-Arquivo") ?? "");
    } catch {
      throw new ErroImportacao("Nome de arquivo inválido.");
    }
    if (!nome || nome.length > 255 || nome.includes("\0"))
      throw new ErroImportacao("Nome de arquivo inválido.");
    etapa = "leitura";
    const rows = await lerArquivo(nome, await conteudo(request));
    etapa = token ? "confirmacao" : "previa";
    return privateApiJson(
      await importar(prisma, rows, {
        usuarioId,
        ignorarPrazoExperiencia:
          request.headers.get("X-Ignorar-Prazo-Experiencia") === "1",
        secret: getAuthRateLimitHmacSecret(),
        nome,
        token,
      }),
    );
  } catch (e) {
    if (e instanceof ErroImportacao)
      return privateApiJson({ mensagem: e.message }, { status: e.status });
    const res = privateApiError(e);
    if (res.status !== 500) return res;
    const correlationId = randomUUID();
    const erro = e as {
      code?: unknown;
      meta?: {
        code?: unknown;
        driverAdapterError?: { cause?: { originalCode?: unknown } };
      };
    } | null;
    const codigo = (valor: unknown) =>
      typeof valor === "string" && /^[A-Z0-9]{5}$/.test(valor)
        ? valor
        : undefined;
    // As mensagens do Prisma podem conter parâmetros da consulta e dados pessoais.
    console.error(
      JSON.stringify({
        event: "rh.importacao.falha",
        correlationId,
        etapa,
        code: codigo(erro?.code),
        sqlState: codigo(
          erro?.meta?.code ??
            erro?.meta?.driverAdapterError?.cause?.originalCode,
        ),
      }),
    );
    return privateApiJson(
      {
        mensagem:
          "Não foi possível concluir a importação. Confira a listagem antes de tentar novamente.",
        correlationId,
      },
      { status: 500, headers: { "X-Correlation-ID": correlationId } },
    );
  }
}
