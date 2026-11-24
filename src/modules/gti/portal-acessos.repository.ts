import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { acquirePerfisLock } from "@/modules/admin/perfis/perfis-lock";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { PrismaAuthorizationRepository } from "@/modules/auth/authorization/authorization.repository";
import {
  conferirAlteracao,
  conflitoAcessos,
  gerenciarAcessos,
  type AlteracaoAcessos,
  type AlvoAcessos,
} from "./portal-acessos.service";
import { PortalError } from "./portais.service";

const identificacao = { id: true, nome: true, ativo: true } as const;
const portalSelect = {
  ...identificacao,
  versao: true,
  locais: {
    select: { uf: true, area: true },
    orderBy: [{ uf: "asc" }, { area: "asc" }],
  },
} as const satisfies Prisma.PortalSelect;
type PortalOpcao = Prisma.PortalGetPayload<{ select: typeof portalSelect }>;
type PerfilOpcao = Prisma.PerfilGetPayload<{ select: typeof identificacao }>;
export type SelecaoAcessos =
  | {
      eixo: "portal";
      alvo: PortalOpcao;
      versao: number;
      opcoes: (PerfilOpcao & { vinculado: boolean })[];
    }
  | {
      eixo: "perfil";
      alvo: PerfilOpcao;
      versao: number;
      opcoes: (PortalOpcao & { vinculado: boolean })[];
    };

export class PortalAcessosRepository {
  constructor(private readonly db: PrismaClient) {}

  listarPerfis() {
    return this.db.perfil.findMany({
      where: { OR: [{ ativo: true }, { portais: { some: {} } }] },
      select: identificacao,
      orderBy: { nome: "asc" },
    });
  }

  obter(alvo: AlvoAcessos, podeEditar: boolean): Promise<SelecaoAcessos> {
    return this.db.$transaction(
      async (tx) => {
        if (alvo.eixo === "portal") {
          const portal = await tx.portal.findUnique({
            where: { id: alvo.id },
            select: { ...portalSelect, versaoAcessos: true },
          });
          if (!portal) throw new PortalError("Portal não encontrado.", 404);
          const { versaoAcessos, ...dados } = portal;
          const vinculado = { some: { portalId: alvo.id } };
          const perfis = await tx.perfil.findMany({
            where: podeEditar
              ? { OR: [{ ativo: true }, { portais: vinculado }] }
              : { portais: vinculado },
            select: {
              ...identificacao,
              portais: {
                where: { portalId: alvo.id },
                select: { portalId: true },
              },
            },
            orderBy: { nome: "asc" },
          });
          return {
            eixo: "portal",
            alvo: dados,
            versao: versaoAcessos,
            opcoes: perfis.map(({ portais, ...perfil }) => ({
              ...perfil,
              vinculado: portais.length > 0,
            })),
          };
        }

        const perfil = await tx.perfil.findUnique({
          where: { id: alvo.id },
          select: { ...identificacao, versaoAcessos: true },
        });
        if (!perfil) throw new PortalError("Perfil não encontrado.", 404);
        const { versaoAcessos, ...dados } = perfil;
        const portais = await tx.portal.findMany({
          where:
            podeEditar && perfil.ativo
              ? undefined
              : { perfis: { some: { perfilId: alvo.id } } },
          select: {
            ...portalSelect,
            perfis: {
              where: { perfilId: alvo.id },
              select: { perfilId: true },
            },
          },
          orderBy: { nome: "asc" },
        });
        return {
          eixo: "perfil",
          alvo: dados,
          versao: versaoAcessos,
          opcoes: portais.map(({ perfis, ...portal }) => ({
            ...portal,
            vinculado: perfis.length > 0,
          })),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  salvar(
    alvo: AlvoAcessos,
    alteracao: AlteracaoAcessos,
    executor: string,
    requestId: string,
  ) {
    return this.db.$transaction(
      async (tx) => {
        await acquirePerfisLock(tx);
        // A substituição do Admin usa outro bloqueio. A linha do executor
        // serializa a confirmação com a inativação da conta nesse fluxo.
        await tx.$queryRaw`SELECT id FROM usuarios WHERE id = ${executor}::uuid FOR SHARE`;
        const usuario = await tx.usuario.findUnique({
          where: { id: executor },
          select: {
            status: true,
            tipoUsuario: true,
            bloqueioTecnicoEmail: true,
            trocaSenhaObrigatoria: true,
          },
        });
        if (
          usuario?.status !== "ATIVO" ||
          usuario.bloqueioTecnicoEmail ||
          usuario.trocaSenhaObrigatoria ||
          (usuario.tipoUsuario !== "ADMIN" &&
            !(
              await new PrismaAuthorizationRepository(
                tx,
              ).findEffectivePermissionCodes(executor)
            ).includes(gerenciarAcessos))
        )
          throw new AuthorizationError("ACCESS_DENIED");

        const { adicionar, remover } = alteracao;
        const mudancas = [...adicionar, ...remover];
        const porPortal = alvo.eixo === "portal";
        const portalIds = porPortal ? [alvo.id] : mudancas;
        const perfilIds = porPortal ? mudancas : [alvo.id];
        const versoes = new Map(
          alteracao.portais.map(({ id, versao }) => [id, versao]),
        );
        if (
          portalIds.length !== versoes.size ||
          portalIds.some((id) => !versoes.has(id))
        )
          throw new PortalError(
            "Confira na prévia todos os portais afetados.",
            400,
          );

        // Conteúdo e situação também gravam primeiro a linha do portal. Trave todos
        // em ordem fixa para conferir a localização e registrar o impacto exibido.
        const portais = await tx.$queryRaw<
          { id: string; versao: number; versaoAcessos: number }[]
        >`
        SELECT id, versao, versao_acessos AS "versaoAcessos"
        FROM portais WHERE id IN (${Prisma.join(portalIds.map((id) => Prisma.sql`${id}::uuid`))})
        ORDER BY id FOR UPDATE`;
        const perfis = await tx.perfil.findMany({
          where: { id: { in: perfilIds } },
          select: { id: true, ativo: true, versaoAcessos: true },
        });
        const origem = porPortal ? portais[0] : perfis[0];
        if (!origem)
          throw new PortalError(
            porPortal ? "Portal não encontrado." : "Perfil não encontrado.",
            404,
          );
        if (
          origem.versaoAcessos !== alteracao.versao ||
          portais.length !== portalIds.length ||
          portais.some(({ id, versao }) => versoes.get(id) !== versao)
        )
          throw conflitoAcessos();

        const onde = porPortal ? { portalId: alvo.id } : { perfilId: alvo.id };
        const vinculos = await tx.portalPerfil.findMany({ where: onde });
        const par = (id: string) =>
          porPortal
            ? { portalId: alvo.id, perfilId: id }
            : { portalId: id, perfilId: alvo.id };
        conferirAlteracao(
          alteracao,
          new Set(
            vinculos.map((vinculo) =>
              porPortal ? vinculo.perfilId : vinculo.portalId,
            ),
          ),
          new Map(perfis.map(({ id, ativo }) => [id, ativo])),
          (id) => par(id).perfilId,
        );

        if (remover.length)
          await tx.portalPerfil.deleteMany({ where: { OR: remover.map(par) } });
        if (adicionar.length)
          await tx.portalPerfil.createMany({ data: adicionar.map(par) });
        await tx.portal.updateMany({
          where: { id: { in: portalIds } },
          data: {
            versaoAcessos: { increment: porPortal ? mudancas.length : 1 },
          },
        });
        await tx.perfil.updateMany({
          where: { id: { in: perfilIds } },
          data: {
            versaoAcessos: { increment: porPortal ? 1 : mudancas.length },
          },
        });

        const locais = await tx.portalLocal.findMany({
          where: { portalId: { in: portalIds } },
          orderBy: [{ uf: "asc" }, { area: "asc" }],
        });
        const adicionados = new Set(adicionar);
        const removidos = new Set(remover);
        await tx.auditoria.createMany({
          data: portais.map(({ id, versaoAcessos }) => ({
            modulo: "GTI",
            entidade: "PORTAL",
            entidadeId: id,
            usuarioId: executor,
            requestId,
            versaoEntidade: versaoAcessos + (porPortal ? mudancas.length : 1),
            acao: "ATUALIZAR",
            resumo: "Acessos do portal atualizados",
            camposAlterados: ["perfis"],
            dadosAnteriores: {
              perfisRemovidos: porPortal
                ? remover
                : removidos.has(id)
                  ? [alvo.id]
                  : [],
            },
            dadosNovos: {
              perfisAdicionados: porPortal
                ? adicionar
                : adicionados.has(id)
                  ? [alvo.id]
                  : [],
              locais: locais
                .filter((local) => local.portalId === id)
                .map(({ uf, area }) => ({ uf, area })),
            },
          })),
        });
        return { versao: alteracao.versao + mudancas.length };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}
