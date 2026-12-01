import "server-only";

import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { SessionAccessResult } from "@/modules/auth/session/session-access.service";
import { NOME_PERFIL_PORTAIS_BASICOS } from "./navigation";

type Leitor = Pick<
  Extract<SessionAccessResult, { status: "AUTORIZADO" }>,
  "usuarioId" | "tipoUsuario"
>;
type Local = {
  uf: string;
  area: "OPERACIONAL" | "COMERCIAL";
};

function portaisVisiveis(
  leitor: Leitor,
  local: Local,
): Prisma.PortalWhereInput {
  return {
    ativo: true,
    locais: { some: local },
    ...(leitor.tipoUsuario === "ADMIN"
      ? {}
      : {
          perfis: {
            some: {
              perfil: {
                ativo: true,
                usuarios: {
                  some: {
                    usuarioId: leitor.usuarioId,
                    usuario: { ufLotacao: local.uf },
                  },
                },
              },
            },
          },
        }),
  };
}

const cartao = {
  id: true,
  nome: true,
  descricaoCurta: true,
  imagem: true,
  tipo: true,
} as const satisfies Prisma.PortalSelect;

export type PortalCartao = Prisma.PortalGetPayload<{ select: typeof cartao }>;

const responsavel = {
  email: true,
  funcionario: { select: { nome: true } },
} as const;

function contato(
  usuario: {
    email: string;
    funcionario: { nome: string } | null;
  } | null,
) {
  return usuario
    ? { nome: usuario.funcionario?.nome ?? usuario.email, email: usuario.email }
    : null;
}

export class CatalogoPortaisRepository {
  constructor(private readonly db: PrismaClient) {}

  async possuiApenasPortaisBasicos(usuarioId: string): Promise<boolean> {
    const usuario = await this.db.usuario.findUnique({
      where: {
        id: usuarioId,
        perfis: {
          some: {
            perfil: {
              nome: NOME_PERFIL_PORTAIS_BASICOS,
              ativo: true,
              permissoes: { none: {} },
            },
          },
          none: {
            perfil: { ativo: true, nome: { not: NOME_PERFIL_PORTAIS_BASICOS } },
          },
        },
      },
      select: { id: true },
    });
    return usuario !== null;
  }

  listar(leitor: Leitor, local: Local) {
    return this.db.portal.findMany({
      where: portaisVisiveis(leitor, local),
      select: cartao,
      orderBy: [{ nome: "asc" }, { id: "asc" }],
    });
  }

  async obter(leitor: Leitor, local: Local, id: string) {
    const portal = await this.db.$transaction(
      (tx) =>
        tx.portal.findFirst({
          where: { id, ...portaisVisiveis(leitor, local) },
          select: {
            id: true,
            nome: true,
            descricaoCurta: true,
            descricaoCompleta: true,
            tipo: true,
            responsavel: { select: responsavel },
            responsavelEmail: true,
            itens: {
              orderBy: { posicao: "asc" },
              select: {
                id: true,
                nome: true,
                descricao: true,
                urlAcesso: true,
                urlBase: true,
                horario: true,
                responsavel: { select: responsavel },
              },
            },
          },
        }),
      { isolationLevel: "RepeatableRead" },
    );
    if (!portal) return null;

    const { responsavelEmail, ...dados } = portal;
    const contatoPortal =
      contato(portal.responsavel) ??
      (responsavelEmail
        ? { nome: responsavelEmail, email: responsavelEmail }
        : null);
    return {
      ...dados,
      responsavel: contatoPortal,
      itens: portal.itens.map((item) => ({
        ...item,
        responsavel: contato(item.responsavel) ?? contatoPortal,
      })),
    };
  }
}

export type PortalConsulta = NonNullable<
  Awaited<ReturnType<CatalogoPortaisRepository["obter"]>>
>;
