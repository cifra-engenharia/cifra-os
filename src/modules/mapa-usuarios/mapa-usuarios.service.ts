import {
  PRESENCA_ONLINE_WINDOW_MS,
  presencaPayloadSchema,
  type StatusLocalizacao,
} from "./mapa-usuarios.schemas";

import type { Aniversariante } from "./calendario";

export { PRESENCA_ONLINE_WINDOW_MS };

export type PresencaRecord = {
  latitude: number | null;
  longitude: number | null;
  precisaoMetros: number | null;
  statusLocalizacao: StatusLocalizacao;
  localizacaoAtualizadaEm: Date | null;
  ultimaPresencaEm: Date;
  offlineEm: Date | null;
};

export type UsuarioMapaRecord = {
  id: string;
  nome: string;
  fotoId: string | null;
  telefoneFuncional: string | null;
  sessaoAtivaValida: boolean;
  presenca: PresencaRecord | null;
};

export type UsuarioMapaItem = {
  id: string;
  nome: string;
  fotoId: string | null;
  telefoneFuncional: string | null;
  online: boolean;
  latitude: number | null;
  longitude: number | null;
  localizacaoStatus: StatusLocalizacao;
  localizacaoAtualizadaEm: string | null;
};

export type MapaUsuariosResponse = {
  atualizadoEm: string;
  resumo: {
    total: number;
    online: number;
    offline: number;
  };
  usuarios: UsuarioMapaItem[];
};

export type HeartbeatCoordenadas = {
  latitude: number;
  longitude: number;
  precisaoMetros: number | null;
};

export interface MapaUsuariosRepository {
  listarAniversariantes(mes: number): Promise<Aniversariante[]>;
  listarUsuariosRegularesAtivos(agora: Date): Promise<UsuarioMapaRecord[]>;
  registrarHeartbeat(input: {
    usuarioId: string;
    agora: Date;
    localizacaoStatus: StatusLocalizacao;
    coordenadas: HeartbeatCoordenadas | null;
  }): Promise<void>;
  marcarOffline(usuarioId: string, agora: Date): Promise<void>;
}

export function isUsuarioOnline(
  presenca: PresencaRecord | null,
  sessaoAtivaValida: boolean,
  agora: Date,
): boolean {
  if (!sessaoAtivaValida || !presenca) return false;
  if (
    presenca.offlineEm &&
    presenca.offlineEm.getTime() >= presenca.ultimaPresencaEm.getTime()
  ) {
    return false;
  }
  const idadeMs = agora.getTime() - presenca.ultimaPresencaEm.getTime();
  return idadeMs >= -60_000 && idadeMs <= PRESENCA_ONLINE_WINDOW_MS;
}

export class MapaUsuariosService {
  constructor(
    private readonly repository: MapaUsuariosRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async listarAniversariantes(mes: number) {
    const pessoas = await this.repository.listarAniversariantes(mes);
    return pessoas.map(({ nome, fotoId, dia, mes }) => ({ nome, fotoId, dia, mes }));
  }

  async listar(): Promise<MapaUsuariosResponse> {
    const agora = this.now();
    const registros = await this.repository.listarUsuariosRegularesAtivos(agora);

    const usuarios: UsuarioMapaItem[] = registros
      .map((record) => {
        const online = isUsuarioOnline(
          record.presenca,
          record.sessaoAtivaValida,
          agora,
        );
        const hasCoords =
          record.presenca?.latitude != null &&
          record.presenca?.longitude != null;

        return {
          id: record.id,
          nome: record.nome,
          fotoId: record.fotoId,
          telefoneFuncional: record.telefoneFuncional,
          online,
          latitude: hasCoords ? record.presenca!.latitude : null,
          longitude: hasCoords ? record.presenca!.longitude : null,
          localizacaoStatus: record.presenca?.statusLocalizacao ?? "NAO_OBTIDA",
          localizacaoAtualizadaEm:
            hasCoords && record.presenca?.localizacaoAtualizadaEm
              ? record.presenca.localizacaoAtualizadaEm.toISOString()
              : null,
        };
      })
      .sort((a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        return a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" });
      });

    const onlineCount = usuarios.filter((item) => item.online).length;

    return {
      atualizadoEm: agora.toISOString(),
      resumo: {
        total: usuarios.length,
        online: onlineCount,
        offline: usuarios.length - onlineCount,
      },
      usuarios,
    };
  }

  async registrarPresenca(
    contexto: { usuarioId: string; incorporado: boolean },
    rawPayload: unknown,
  ): Promise<{ registrado: boolean; motivo?: "INCORPORACAO" }> {
    if (contexto.incorporado) {
      return { registrado: false, motivo: "INCORPORACAO" };
    }

    const payload = presencaPayloadSchema.parse(rawPayload);
    const agora = this.now();

    if (payload.tipo === "offline") {
      await this.repository.marcarOffline(contexto.usuarioId, agora);
      return { registrado: true };
    }

    const coordenadas: HeartbeatCoordenadas | null =
      payload.latitude !== undefined && payload.longitude !== undefined
        ? {
            latitude: payload.latitude,
            longitude: payload.longitude,
            precisaoMetros: payload.precisaoMetros ?? null,
          }
        : null;

    await this.repository.registrarHeartbeat({
      usuarioId: contexto.usuarioId,
      agora,
      localizacaoStatus: payload.localizacaoStatus,
      coordenadas,
    });

    return { registrado: true };
  }
}
