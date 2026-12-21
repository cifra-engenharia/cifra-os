import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/core/database/prisma";
import { attributedAudit } from "@/core/audit/audit-attribution.server";
import { pessoas } from "./repository";
import { Falha, paraGoogle, publico, hoje } from "./service";
import { z } from "zod";
const cookie = "cifra-google-state";
const scope = "https://www.googleapis.com/auth/calendar.app.created";
function config() {
  const {
    CALENDARIO_CLIENT_ID: id,
    CALENDARIO_CLIENT_SECRET: secret,
    CALENDARIO_KEY: key,
    CALENDARIO_ORIGIN: origin,
  } = process.env;
  if (
    !id ||
    !secret ||
    !key ||
    Buffer.from(key, "base64").length !== 32 ||
    !origin ||
    new URL(origin).origin !== origin
  )
    throw new Falha("A integração Google ainda não foi configurada.", 503);
  return {
    id,
    secret,
    key: Buffer.from(key, "base64"),
    origin,
    redirect: origin + "/api/calendario/google",
  };
}
function proteger(token: string, id: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", config().key, iv);
  cipher.setAAD(Buffer.from(id));
  return Buffer.concat([
    iv,
    cipher.update(token),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function abrir(value: string, id: string) {
  const bytes = Buffer.from(value, "base64"),
    cipher = createDecipheriv(
      "aes-256-gcm",
      config().key,
      bytes.subarray(0, 12),
    );
  cipher.setAAD(Buffer.from(id));
  cipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([
    cipher.update(bytes.subarray(12, -16)),
    cipher.final(),
  ]).toString();
}
async function token(params: Record<string, string>) {
  const { id, secret } = config();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      ...params,
      client_id: id,
      client_secret: secret,
    }),
    signal: AbortSignal.timeout(9000),
  });
  const json = await res.json();
  if (!res.ok || !json.access_token)
    throw new Error(json.error === "invalid_grant" ? "revogado" : "google");
  return json as {
    access_token: string;
    refresh_token?: string;
    scope: string;
  };
}
async function google(
  access: string,
  path: string,
  method: string,
  body?: object,
  etag?: string,
) {
  return fetch("https://www.googleapis.com/calendar/v3/calendars" + path, {
    method,
    headers: {
      Authorization: "Bearer " + access,
      "Content-Type": "application/json",
      ...(etag ? { "If-Match": etag } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(9000),
    cache: "no-store",
  });
}
export async function conectar(usuarioId: string) {
  const { id, redirect, origin } = config(),
    state = randomBytes(32).toString("hex");
  (await cookies()).set(cookie, proteger(state, usuarioId), {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax",
    maxAge: 600,
    path: "/api/calendario/google",
  });
  return {
    url:
      "https://accounts.google.com/o/oauth2/v2/auth?" +
      new URLSearchParams({
        client_id: id,
        redirect_uri: redirect,
        response_type: "code",
        access_type: "offline",
        scope: scope + " email",
        prompt: "consent select_account",
        state,
      }),
  };
}
export async function vincular(usuarioId: string, params: URLSearchParams) {
  const jar = await cookies(),
    state = jar.get(cookie)?.value;
  jar.delete({ name: cookie, path: "/api/calendario/google" });
  if (
    !state ||
    abrir(state, usuarioId) !== params.get("state") ||
    !params.get("code") ||
    !(await pessoas(prisma, usuarioId)).length
  )
    throw new Falha("Conexão recusada.");
  const auth = await token({
    code: params.get("code")!,
    redirect_uri: config().redirect,
    grant_type: "authorization_code",
  });
  if (!auth.refresh_token || !auth.scope.split(" ").includes(scope))
    throw new Falha("Permissão não concedida.");
  const info = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: "Bearer " + auth.access_token },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const conta = z.email().parse((await info.json()).email);
  const old = await prisma.agendaUsuario.findUnique({ where: { usuarioId } });
  if (old?.conta && old.conta !== conta)
    throw new Falha("Desconecte a conta anterior.");
  let calendario = old?.calendario;
  if (!calendario) {
    const res = await google(auth.access_token, "", "POST", {
      summary: "CIFRA — Eventos",
      timeZone: "America/Sao_Paulo",
    });
    if (!res.ok) throw new Falha("Não foi possível criar a agenda.");
    calendario = z
      .string()
      .min(1)
      .parse((await res.json()).id);
  }
  const data = {
    calendario,
    conta,
    credencial: proteger(auth.refresh_token, usuarioId),
    erro: null,
    tentativa: null,
  };
  await prisma.$transaction([
    prisma.agendaUsuario.upsert({
      where: { usuarioId },
      create: { usuarioId, ...data },
      update: data,
    }),
    prisma.auditoria.create({
      data: {
        usuarioId,
        entidadeId: usuarioId,
        modulo: "CALENDARIO",
        entidade: "AGENDA",
        acao: "CONECTAR",
      },
    }),
  ]);
}
export async function preferencia(usuarioId: string, raw: unknown) {
  const acao = z
    .discriminatedUnion("acao", [
      z.object({ acao: z.literal("conectar") }),
      z.object({ acao: z.literal("aniversarios"), valor: z.boolean() }),
      z.object({ acao: z.literal("verificar"), id: z.uuid() }),
      z.object({ acao: z.literal("desconectar"), remover: z.boolean() }),
      z.object({
        acao: z.literal("selecionar"),
        versao: z.number().int().positive(),
        id: z.uuid(),
        valor: z.boolean(),
      }),
    ])
    .parse(raw);
  if (acao.acao === "aniversarios") {
    const data = { aniversarios: acao.valor };
    await prisma.agendaUsuario.upsert({
      where: { usuarioId },
      create: { usuarioId, ...data },
      update: data,
    });
    return {};
  }
  if (!(await pessoas(prisma, usuarioId)).length)
    throw new Falha("Use uma conta com vínculo ativo.", 403);
  if (acao.acao === "conectar") return conectar(usuarioId);
  const pref = await prisma.agendaUsuario.findUnique({ where: { usuarioId } });
  if (!pref?.credencial || !pref.calendario)
    throw new Falha("Conecte sua conta Google.", 409);

  const tentativa = new Date();
  const escrita = acao.acao !== "verificar";
  if (escrita) {
    const lock = await prisma.agendaUsuario.updateMany({
      where: {
        usuarioId,
        credencial: pref.credencial,
        OR: [
          { tentativa: null },
          { tentativa: { lt: new Date(+tentativa - 120000) } },
        ],
      },
      data: {
        tentativa,
      },
    });
    if (!lock.count) throw new Falha("Aguarde a operação anterior.", 409);
  }
  let removidas = 0;
  try {
    const path = "/" + encodeURIComponent(pref.calendario) + "/events/";
    const credencial = pref.credencial;
    const acesso = async () =>
      (
        await token({
          grant_type: "refresh_token",
          refresh_token: abrir(credencial, usuarioId),
        })
      ).access_token;
    if (acao.acao === "desconectar") {
      if (acao.remover) {
        const copias = await prisma.copiaAgenda.findMany({
          where: { usuarioId },
          select: { externo: true, eventoId: true },
        });
        if (copias.length) {
          const access = await acesso();
          for (const copia of copias) {
            if (Date.now() - tentativa.getTime() > 75000)
              throw new Falha(
                "Remoção incompleta. Tente desconectar novamente.",
                503,
              );
            const url =
              path + encodeURIComponent(copia.externo.replaceAll("-", ""));
            const item = await consultarCopia(access, url, true);
            if (item) {
              if (!vigenteGoogle(item.end)) continue;
              await excluir(access, url, item.etag);
              removidas++;
            }
            await prisma.copiaAgenda.delete({
              where: {
                usuarioId_eventoId: { usuarioId, eventoId: copia.eventoId },
                externo: copia.externo,
              },
            });
          }
        }
      }
      await prisma.$transaction(async (tx) => {
        await tx.agendaUsuario.update({
          where: { usuarioId, tentativa },
          data: {
            conta: null,
            calendario: null,
            credencial: null,
            erro: null,
            tentativa: null,
          },
        });
        await tx.copiaAgenda.deleteMany({ where: { usuarioId } });
        await tx.auditoria.create({
          data: await attributedAudit({
            usuarioId,
            entidadeId: usuarioId,
            modulo: "CALENDARIO",
            entidade: "AGENDA",
            acao: "DESCONECTAR",
          }),
        });
      });
      return {};
    }

    const eventoId = acao.id;
    const key = { usuarioId, eventoId };
    const where = { usuarioId_eventoId: key };
    const e = await prisma.eventoCalendario.findUnique({
      where: { id: eventoId },
    });
    const [eu] = await pessoas(prisma, usuarioId);
    if (!eu || !e || !publico(e, eu))
      throw new Falha("Evento indisponível.", 403);
    if (acao.acao === "selecionar" && acao.versao !== e.versao)
      throw new Falha(
        "O evento mudou. Confira os detalhes atuais e confirme novamente.",
        409,
      );
    const salvar = acao.acao === "selecionar" && acao.valor;
    if (salvar && (e.cancelado || e.fim.slice(0, 10) < hoje()))
      throw new Falha("Evento cancelado ou encerrado.", 409);
    let copia = await prisma.copiaAgenda.findUnique({ where });
    if (!copia && !salvar) return { salvo: false };
    const access = await acesso();
    let externo = copia?.externo ?? randomUUID();
    const url = path + externo.replaceAll("-", "");
    if (acao.acao === "verificar")
      return { salvo: !!(await conferir(access, url)) };
    if (!salvar) {
      await excluir(access, url);
    } else {
      const etag = copia?.versao ? await conferir(access, url) : null;
      const validarRevisao = async () => {
        const [atual] = await pessoas(prisma, usuarioId);
        if (
          !atual ||
          !publico(e, atual) ||
          !(await prisma.eventoCalendario.count({
            where: { id: eventoId, versao: e.versao, cancelado: false },
          }))
        )
          throw new Falha("O evento mudou. Reabra os detalhes.", 409);
      };
      await validarRevisao();
      if (!copia) {
        copia = await prisma.copiaAgenda.create({
          data: { ...key, externo, selecionado: false },
        });
      } else if (!etag && copia.versao) {
        externo = randomUUID();
        await prisma.copiaAgenda.update({
          where,
          data: { externo, versao: 0, selecionado: false },
        });
      }
      const payload = paraGoogle(
        e,
        config().origin +
          "/calendario?evento=" +
          eventoId +
          "&mes=" +
          e.inicio.slice(0, 7),
      );
      if (etag) {
        if (copia.versao !== e.versao) {
          const res = await google(access, url, "PUT", payload, etag);
          if (!res.ok) throw new Error("google");
        }
      } else {
        const res = await google(access, path.slice(0, -1), "POST", {
          ...payload,
          id: externo.replaceAll("-", ""),
        });
        if (res.status === 409) {
          // Um envio anterior pode ter sido concluído sem devolver a resposta.
          const destino = path + externo.replaceAll("-", "");
          const existente = await conferir(access, destino);
          if (!existente) {
            await prisma.copiaAgenda.update({
              where,
              data: { externo: randomUUID(), versao: 0, selecionado: false },
            });
            throw new Falha(
              "A cópia foi excluída no Google. Tente adicionar novamente.",
              409,
            );
          }
          await validarRevisao();
          if (!(await google(access, destino, "PUT", payload, existente)).ok)
            throw new Error("google");
        } else if (!res.ok) throw new Error("google");
      }
    }
    await prisma.$transaction(async (tx) => {
      await tx.agendaUsuario.update({
        where: { usuarioId, tentativa },
        data: { tentativa: null, erro: null },
      });
      if (salvar)
        await tx.copiaAgenda.update({
          where,
          data: { selecionado: true, versao: e.versao },
        });
      else await tx.copiaAgenda.delete({ where });
      await tx.auditoria.create({
        data: await attributedAudit({
          usuarioId,
          entidadeId: usuarioId,
          modulo: "CALENDARIO",
          entidade: "AGENDA",
          acao: salvar ? "SALVAR" : "REMOVER",
          dadosNovos: { eventoId },
        }),
      });
    });
    return { salvo: salvar };
  } catch (error) {
    const revogado = error instanceof Error && error.message === "revogado";
    if (revogado)
      await prisma.agendaUsuario.updateMany({
        where: { usuarioId, credencial: pref.credencial },
        data: { erro: "revogado" },
      });
    if (acao.acao === "desconectar" && acao.remover)
      throw new Falha(
        "Remoção incompleta. Cópias removidas nesta tentativa: " +
          removidas +
          ". " +
          (revogado
            ? "Reconecte a conta e tente novamente."
            : "A conta continua conectada. Tente desconectar novamente."),
        503,
      );
    if (error instanceof Falha) throw error;
    throw new Falha(
      revogado
        ? "Reconecte sua conta em Google Agenda."
        : "Não foi possível concluir a operação no Google Agenda. Tente novamente.",
      502,
    );
  } finally {
    if (escrita)
      await prisma.agendaUsuario.updateMany({
        where: { usuarioId, tentativa },
        data: { tentativa: null },
      });
  }
}

function vigenteGoogle(end: unknown) {
  const fim = z
    .union([
      z.object({ date: z.iso.date() }),
      z.object({ dateTime: z.iso.datetime({ offset: true }) }),
    ])
    .parse(end);
  return "date" in fim
    ? fim.date > hoje()
    : Date.parse(fim.dateTime) > Date.now();
}
async function conferir(access: string, url: string) {
  return (await consultarCopia(access, url, false))?.etag ?? null;
}
async function consultarCopia(access: string, url: string, comFim: boolean) {
  const res = await google(
    access,
    url + "?fields=status,etag" + (comFim ? ",end" : ""),
    "GET",
  );
  if ([404, 410].includes(res.status)) return null;
  if (!res.ok) throw new Error("google");
  const item = await res.json();
  if (item.status === "cancelled") return null;
  if (!item.etag || !["tentative", "confirmed"].includes(item.status))
    throw new Error("google");
  return { etag: String(item.etag), end: item.end as unknown };
}
async function excluir(access: string, url: string, etag?: string) {
  const res = await google(access, url, "DELETE", undefined, etag);
  if (!res.ok && ![404, 410].includes(res.status)) throw new Error("google");
}
