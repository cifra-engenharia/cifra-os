import "server-only";
import { attributedAudit } from "@/core/audit/audit-attribution.server";
import type { PrismaClient } from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";
import { camposReservadosItem, nomeNoHistorico } from "./portal-auditoria";
import { autorizarEscritaPortal } from "./portal-write-authorization";
import {
  novosResponsaveis,
  validarPublicacao,
  PortalError,
  permissoesExclusao,
  type Rascunho,
} from "./portais.service";

const contato = {
  id: true,
  email: true,
  status: true,
  funcionario: { select: { nome: true } },
} as const;
const detalhe = {
  _count: { select: { perfis: true } },
  responsavel: { select: contato },
  locais: {
    select: { uf: true, area: true },
    orderBy: [{ uf: "asc" }, { area: "asc" }],
  },
  itens: {
    orderBy: { posicao: "asc" },
    include: { responsavel: { select: contato } },
  },
} as const satisfies Prisma.PortalInclude;
export type PortalDetalhe = Prisma.PortalGetPayload<{
  include: typeof detalhe;
}>;
function snapshot(portal: PortalDetalhe) {
  return {
    nome: nomeNoHistorico(portal.nome),
    tipo: portal.tipo,
    responsavelId: portal.responsavelId,
    locais: portal.locais,
    itens: portal.itens.map(({ id, nome, posicao, responsavelId }) => ({
      id,
      nome: nomeNoHistorico(nome),
      posicao,
      responsavelId,
    })),
  };
}

function mudancasReservadas(
  anterior: PortalDetalhe | null,
  depois: PortalDetalhe,
) {
  const anteriores = new Map(anterior?.itens.map((item) => [item.id, item]));
  return depois.itens.flatMap((item) => {
    const antes = anteriores.get(item.id);
    if (!antes) return [];
    const campos = camposReservadosItem.filter(
      (campo) =>
        antes[campo] !== item[campo] &&
        (campo !== "nome" ||
          nomeNoHistorico(antes.nome) === nomeNoHistorico(item.nome)),
    );
    return campos.length ? [{ id: item.id, campos }] : [];
  });
}
export class PortalRepository {
  constructor(private db: PrismaClient) {}
  listar() {
    return this.db.portal.findMany({
      select: {
        id: true,
        nome: true,
        ativo: true,
        versao: true,
        versaoAcessos: true,
      },
      orderBy: { nome: "asc" },
    });
  }

  async excluir(
    id: string,
    revisoes: { versao: number; versaoAcessos: number },
    executor: string,
    requestId: string,
  ) {
    return this.db.$transaction(
      async (tx) => {
        await autorizarEscritaPortal(tx, executor, permissoesExclusao);
        const anterior = await tx.portal.findUnique({
          where: { id },
          select: {
            nome: true,
            ativo: true,
            perfis: {
              select: { perfilId: true },
              orderBy: { perfilId: "asc" },
            },
          },
        });
        if (!anterior) throw new PortalError("Portal não encontrado.", 404);

        const excluidos = await tx.portal.deleteMany({
          where: { id, ...revisoes },
        });
        if (!excluidos.count)
          throw new PortalError(
            "O cadastro ou os acessos mudaram. Feche a confirmação e confira a lista atualizada.",
            409,
          );

        // A exclusão em cascata remove os vínculos. Avance a revisão do outro lado.
        const perfisRemovidos = anterior.perfis.map(({ perfilId }) => perfilId);
        if (perfisRemovidos.length)
          await tx.perfil.updateMany({
            where: { id: { in: perfisRemovidos } },
            data: { versaoAcessos: { increment: 1 } },
          });

        await tx.auditoria.create({
          data: await attributedAudit({
            modulo: "GTI",
            entidade: "PORTAL",
            entidadeId: id,
            acao: "EXCLUIR",
            resumo: "Portal excluído",
            usuarioId: executor,
            requestId,
            versaoEntidade: revisoes.versao + 1,
            dadosAnteriores: {
              nome: nomeNoHistorico(anterior.nome),
              ativo: anterior.ativo,
              perfisRemovidos,
            },
          }),
        });
        return { id };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
  async obter(id: string) {
    const portal = await this.db.portal.findUnique({
      where: { id },
      include: detalhe,
    });
    if (!portal) throw new PortalError("Portal não encontrado.", 404);
    return portal;
  }
  responsaveis(termo: string) {
    const busca = { contains: termo, mode: "insensitive" } as const;
    return this.db.usuario.findMany({
      where: {
        status: "ATIVO",
        OR: [{ email: busca }, { funcionario: { nome: busca } }],
      },
      select: {
        id: true,
        email: true,
        funcionario: { select: { nome: true } },
      },
      orderBy: { email: "asc" },
      take: 30,
    });
  }
  async alterarStatus(
    id: string,
    versao: number,
    ativo: boolean,
    executor: string,
    requestId: string,
  ) {
    return this.db.$transaction(async (tx) => {
      const mudou = await tx.portal.updateMany({
        where: { id, versao, ativo: !ativo },
        data: { ativo, versao: { increment: 1 } },
      });
      if (!mudou.count)
        throw new PortalError(
          "A situação ou versão mudou. Sua alteração local não foi salva. Recarregue o portal.",
          409,
        );
      const portal = await tx.portal.findUniqueOrThrow({
        where: { id },
        include: detalhe,
      });
      if (ativo) validarPublicacao(portal);
      await tx.auditoria.create({
        data: await attributedAudit({
          modulo: "GTI",
          entidade: "PORTAL",
          entidadeId: id,
          usuarioId: executor,
          requestId,
          versaoEntidade: portal.versao,
          acao: ativo ? "ATIVAR" : "INATIVAR",
          resumo: ativo ? "Portal publicado" : "Portal retirado da consulta",
          camposAlterados: ["ativo"],
          dadosAnteriores: { ativo: !ativo },
          dadosNovos: { ativo },
        }),
      });
      return {
        ativo,
        versao: portal.versao,
        aviso:
          ativo && !portal._count.perfis ? "Nenhum perfil possui acesso" : null,
      };
    });
  }
  async salvar(
    dados: Rascunho,
    executor: string,
    requestId: string,
    edicao?: { id: string; versao: number },
  ) {
    return this.db.$transaction(async (tx) => {
      const { itens, locais, responsavelEmail, ...conteudo } = dados;
      if (edicao) {
        const atualizados = await tx.portal.updateMany({
          where: edicao,
          data: { versao: { increment: 1 } },
        });
        if (!atualizados.count)
          throw new PortalError(
            "O cadastro mudou. Suas alterações locais não foram salvas. Recarregue o portal.",
            409,
          );
      }
      const anterior = edicao
        ? await tx.portal.findUniqueOrThrow({
            where: { id: edicao.id },
            include: detalhe,
          })
        : null;
      const campos = {
        ...conteudo,
        responsavelEmail:
          responsavelEmail === undefined && !conteudo.responsavelId
            ? (anterior?.responsavelEmail ?? null)
            : (responsavelEmail ?? null),
      };
      if (anterior?.ativo) validarPublicacao({ ...campos, itens, locais });
      const novos = novosResponsaveis(dados, anterior);
      if (novos.length) {
        const ativos = await tx.$queryRaw<{ id: string }[]>(
          Prisma.sql`SELECT id FROM usuarios WHERE id::text IN (${Prisma.join(novos)}) AND status = 'ATIVO' ORDER BY id FOR SHARE`,
        );
        if (ativos.length !== novos.length)
          throw new PortalError("Selecione um responsável ativo.", 400);
      }
      const portal = edicao
        ? await tx.portal.update({
            where: { id: edicao.id },
            data: { ...campos, responsavelId: campos.responsavelId ?? null },
          })
        : await tx.portal.create({ data: campos });
      // Recriar na transação com os mesmos IDs permite trocar simultaneamente nomes e posições únicos.
      if (anterior) {
        await tx.portalItem.deleteMany({ where: { portalId: portal.id } });
        await tx.portalLocal.deleteMany({ where: { portalId: portal.id } });
      }
      if (itens.length)
        await tx.portalItem.createMany({
          data: itens.map((item, i) => ({
            ...item,
            portalId: portal.id,
            posicao: i + 1,
          })),
        });
      if (locais.length)
        await tx.portalLocal.createMany({
          data: locais.map((local) => ({ ...local, portalId: portal.id })),
        });
      const depois = await tx.portal.findUniqueOrThrow({
        where: { id: portal.id },
        include: detalhe,
      });
      const alterados = (Object.keys(campos) as (keyof typeof campos)[]).filter(
        (k) => (anterior ? anterior[k] !== depois[k] : depois[k] != null),
      );
      const itemCampos = (p: PortalDetalhe) =>
        p.itens.map(
          ({
            id,
            nome,
            descricao,
            urlAcesso,
            urlBase,
            horario,
            responsavelId,
          }) => ({
            id,
            nome,
            descricao,
            urlAcesso,
            urlBase,
            horario,
            responsavelId,
          }),
        );
      const camposAlterados: string[] = [...alterados];
      if (
        !anterior ||
        JSON.stringify(itemCampos(anterior)) !==
          JSON.stringify(itemCampos(depois))
      )
        camposAlterados.push("itens");
      if (
        !anterior ||
        JSON.stringify(anterior.locais) !== JSON.stringify(depois.locais)
      )
        camposAlterados.push("locais");
      await tx.auditoria.create({
        data: await attributedAudit({
          modulo: "GTI",
          entidade: "PORTAL",
          entidadeId: portal.id,
          acao: edicao ? "ATUALIZAR" : "CRIAR",
          usuarioId: executor,
          requestId,
          versaoEntidade: depois.versao,
          resumo: edicao
            ? "Conteúdo do portal atualizado"
            : "Portal inativo cadastrado",
          camposAlterados,
          dadosAnteriores: anterior ? snapshot(anterior) : undefined,
          dadosNovos: {
            ...snapshot(depois),
            itensCamposAlterados: mudancasReservadas(anterior, depois),
          },
        }),
      });
      return depois;
    });
  }
}
