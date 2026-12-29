import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";
import type { Aniversariante } from "./calendario";

import type {
  HeartbeatCoordenadas,
  MapaUsuariosRepository,
  UsuarioMapaRecord,
} from "./mapa-usuarios.service";
import type { StatusLocalizacao } from "./mapa-usuarios.schemas";

type MapaUsuariosPrismaClient = Pick<
  PrismaClient,
  "usuario" | "presencaUsuario" | "sessaoAplicacao" | "$queryRaw"
>;

function hasActiveSession(
  sessoes: Array<{
    iniciadaEm: Date;
    ultimaAtividadeEm: Date;
    timeoutInatividadeMinutos: number;
    duracaoMaximaHoras: number;
  }>,
  agora: Date,
): boolean {
  const nowMs = agora.getTime();
  return sessoes.some((sessao) => {
    const idleLimit =
      sessao.ultimaAtividadeEm.getTime() +
      sessao.timeoutInatividadeMinutos * 60 * 1_000;
    const absoluteLimit =
      sessao.iniciadaEm.getTime() +
      sessao.duracaoMaximaHoras * 60 * 60 * 1_000;
    return nowMs < idleLimit && nowMs < absoluteLimit;
  });
}

export class PrismaMapaUsuariosRepository implements MapaUsuariosRepository {
  constructor(private readonly prisma: MapaUsuariosPrismaClient) {}

  listarAniversariantes(mes: number) {
    // Extrai os componentes da data civil no banco, sem carregar o ano de nascimento.
    return this.prisma.$queryRaw<Aniversariante[]>`
      SELECT COALESCE(u.nome, f.nome) AS nome,
             CASE WHEN u.exibir_foto THEN u.id END AS "fotoId",
             EXTRACT(DAY FROM f.data_nascimento)::int AS dia,
             EXTRACT(MONTH FROM f.data_nascimento)::int AS mes
      FROM funcionarios f
      LEFT JOIN usuarios u ON u.funcionario_id = f.id
        AND u.tipo_usuario = 'REGULAR' AND u.status = 'ATIVO'
      WHERE EXTRACT(MONTH FROM f.data_nascimento) = ${mes}
        AND EXISTS (
          SELECT 1 FROM vinculos_funcionarios v
          WHERE v.funcionario_id = f.id AND v.data_desligamento IS NULL
        )
      ORDER BY f.id
    `;
  }

  async listarUsuariosRegularesAtivos(
    agora: Date,
  ): Promise<UsuarioMapaRecord[]> {
    const usuarios = await this.prisma.usuario.findMany({
      where: {
        tipoUsuario: "REGULAR",
        status: "ATIVO",
      },
      select: {
        id: true,
        nome: true,
        exibirFoto: true,
        telefoneFuncional: true,
        funcionario: {
          select: { nome: true },
        },
        presenca: {
          select: {
            latitude: true,
            longitude: true,
            precisaoMetros: true,
            statusLocalizacao: true,
            localizacaoAtualizadaEm: true,
            ultimaPresencaEm: true,
            offlineEm: true,
          },
        },
        sessoesAplicacao: {
          select: {
            iniciadaEm: true,
            ultimaAtividadeEm: true,
            timeoutInatividadeMinutos: true,
            duracaoMaximaHoras: true,
          },
        },
      },
    });

    return usuarios.map((usuario) => ({
      id: usuario.id,
      nome:
        usuario.nome ??
        usuario.funcionario?.nome ??
        "Usuário sem nome vinculado",
      fotoId: usuario.exibirFoto ? usuario.id : null,
      telefoneFuncional: usuario.telefoneFuncional,
      sessaoAtivaValida: hasActiveSession(usuario.sessoesAplicacao, agora),
      presenca: usuario.presenca,
    }));
  }

  async registrarHeartbeat(input: {
    usuarioId: string;
    agora: Date;
    localizacaoStatus: StatusLocalizacao;
    coordenadas: HeartbeatCoordenadas | null;
  }): Promise<void> {
    const coordsCreate = input.coordenadas
      ? {
          latitude: input.coordenadas.latitude,
          longitude: input.coordenadas.longitude,
          precisaoMetros: input.coordenadas.precisaoMetros,
          localizacaoAtualizadaEm: input.agora,
        }
      : {};

    const coordsUpdate = input.coordenadas
      ? {
          latitude: input.coordenadas.latitude,
          longitude: input.coordenadas.longitude,
          precisaoMetros: input.coordenadas.precisaoMetros,
          localizacaoAtualizadaEm: input.agora,
        }
      : {};

    await this.prisma.presencaUsuario.upsert({
      where: { usuarioId: input.usuarioId },
      create: {
        usuarioId: input.usuarioId,
        statusLocalizacao: input.localizacaoStatus,
        ultimaPresencaEm: input.agora,
        offlineEm: null,
        ...coordsCreate,
      },
      update: {
        statusLocalizacao: input.localizacaoStatus,
        ultimaPresencaEm: input.agora,
        offlineEm: null,
        ...coordsUpdate,
      },
      select: { usuarioId: true },
    });
  }

  async marcarOffline(usuarioId: string, agora: Date): Promise<void> {
    await this.prisma.presencaUsuario.updateMany({
      where: { usuarioId },
      data: { offlineEm: agora },
    });
  }

  async marcarOfflineSeSemSessaoAtiva(
    authUserId: string,
    agora: Date,
  ): Promise<void> {
    const usuario = await this.prisma.usuario.findUnique({
      where: { authUserId },
      select: {
        id: true,
        sessoesAplicacao: {
          select: {
            iniciadaEm: true,
            ultimaAtividadeEm: true,
            timeoutInatividadeMinutos: true,
            duracaoMaximaHoras: true,
          },
        },
      },
    });
    if (!usuario) return;
    if (!hasActiveSession(usuario.sessoesAplicacao, agora)) {
      await this.marcarOffline(usuario.id, agora);
    }
  }
}
