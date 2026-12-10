import "server-only";

import { literalContains } from "@/core/database/literal-contains";
import { ufsLotacao, type UfLotacao } from "@/core/lotacao/estados";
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
  local: Prisma.PortalLocalWhereInput,
  uf: string | null,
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
                    usuario: { ufLotacao: uf },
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
      where: portaisVisiveis(leitor, local, local.uf),
      select: cartao,
      orderBy: [{ nome: "asc" }, { id: "asc" }],
    });
  }

  buscar(leitor: Leitor, uf: UfLotacao | null, termo: string, limite: number) {
    if (leitor.tipoUsuario !== "ADMIN" && !uf) return Promise.resolve([]);
    const local = { uf: uf ?? { in: [...ufsLotacao] } };
    return this.db.portal.findMany({
      where: {
        ...portaisVisiveis(leitor, local, uf),
        nome: literalContains(termo),
      },
      select: {
        id: true,
        nome: true,
        imagem: true,
        tipo: true,
        locais: {
          where: local,
          select: { uf: true, area: true },
          orderBy: [{ uf: "asc" }, { area: "asc" }],
          take: limite,
        },
      },
      orderBy: [{ nome: "asc" }, { id: "asc" }],
      take: limite,
    });
  }

  async obter(leitor: Leitor, local: Local, id: string) {
    const portal = await this.db.$transaction(
      (tx) =>
        tx.portal.findFirst({
          where: { id, ...portaisVisiveis(leitor, local, local.uf) },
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
