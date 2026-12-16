import { describe, expect, it, vi } from "vitest";

import {
  MapaUsuariosService,
  PRESENCA_ONLINE_WINDOW_MS,
  type MapaUsuariosRepository,
  type UsuarioMapaRecord,
} from "./mapa-usuarios.service";

function makeRecord(
  overrides: Partial<UsuarioMapaRecord> = {},
): UsuarioMapaRecord {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    nome: "Ana Paula",
    fotoId: null,
    telefoneFuncional: "(81) 99999-0001",
    sessaoAtivaValida: true,
    presenca: {
      latitude: -8.0476,
      longitude: -34.877,
      precisaoMetros: 25,
      statusLocalizacao: "DISPONIVEL",
      localizacaoAtualizadaEm: new Date("2026-12-11T15:00:00.000Z"),
      ultimaPresencaEm: new Date("2026-12-11T15:01:30.000Z"),
      offlineEm: null,
    },
    ...overrides,
  };
}

function makeRepo(records: UsuarioMapaRecord[] = []): MapaUsuariosRepository {
  return {
    listarUsuariosRegularesAtivos: vi.fn().mockResolvedValue(records),
    listarAniversariantes: vi.fn().mockResolvedValue([]),
    registrarHeartbeat: vi.fn().mockResolvedValue(undefined),
    marcarOffline: vi.fn().mockResolvedValue(undefined),
  };
}

describe("MapaUsuariosService", () => {
  const now = new Date("2026-12-11T15:02:00.000Z");

  it("classifica como online apenas quem tem presença recente, sessão ativa e sem saída posterior", async () => {
    const repo = makeRepo([
      makeRecord({
        id: "11111111-1111-4111-8111-111111111111",
        nome: "Carlos Silva",
        fotoId: "11111111-1111-4111-8111-111111111111",
        presenca: {
          latitude: -8.05,
          longitude: -34.88,
          precisaoMetros: 15,
          statusLocalizacao: "DISPONIVEL",
          localizacaoAtualizadaEm: new Date("2026-12-11T15:00:00.000Z"),
          ultimaPresencaEm: new Date(now.getTime() - 30_000),
          offlineEm: null,
        },
      }),
      makeRecord({
        id: "22222222-2222-4222-8222-222222222222",
        nome: "Beatriz Costa",
        presenca: {
          latitude: -8.06,
          longitude: -34.89,
          precisaoMetros: 30,
          statusLocalizacao: "DISPONIVEL",
          localizacaoAtualizadaEm: new Date("2026-12-11T14:50:00.000Z"),
          ultimaPresencaEm: new Date(
            now.getTime() - PRESENCA_ONLINE_WINDOW_MS - 1_000,
          ),
          offlineEm: null,
        },
      }),
      makeRecord({
        id: "33333333-3333-4333-8333-333333333333",
        nome: "Daniel Lima",
        presenca: {
          latitude: -8.07,
          longitude: -34.9,
          precisaoMetros: 20,
          statusLocalizacao: "DISPONIVEL",
          localizacaoAtualizadaEm: new Date("2026-12-11T15:01:00.000Z"),
          ultimaPresencaEm: new Date(now.getTime() - 10_000),
          offlineEm: new Date(now.getTime() - 5_000),
        },
      }),
      makeRecord({
        id: "44444444-4444-4444-8444-444444444444",
        nome: "Erika Souza",
        sessaoAtivaValida: false,
        presenca: {
          latitude: -8.08,
          longitude: -34.91,
          precisaoMetros: 20,
          statusLocalizacao: "DISPONIVEL",
          localizacaoAtualizadaEm: new Date("2026-12-11T15:01:00.000Z"),
          ultimaPresencaEm: new Date(now.getTime() - 10_000),
          offlineEm: null,
        },
      }),
      makeRecord({
        id: "55555555-5555-4555-8555-555555555555",
        nome: "Amanda Rocha",
        telefoneFuncional: null,
        presenca: null,
      }),
    ]);

    const service = new MapaUsuariosService(repo, () => now);
    const result = await service.listar();

    expect(result.usuarios.map((u) => [u.nome, u.online])).toEqual([
      ["Carlos Silva", true],
      ["Amanda Rocha", false],
      ["Beatriz Costa", false],
      ["Daniel Lima", false],
      ["Erika Souza", false],
    ]);
    expect(result.usuarios[0].fotoId).toBe("11111111-1111-4111-8111-111111111111");
    expect(result.usuarios[1]).toMatchObject({
      nome: "Amanda Rocha",
      fotoId: null,
      telefoneFuncional: null,
      online: false,
      latitude: null,
      longitude: null,
      localizacaoStatus: "NAO_OBTIDA",
    });
    expect(result.resumo).toEqual({ total: 5, online: 1, offline: 4 });
  });

  it("ignora registro de presença quando há incorporação ativa", async () => {
    const repo = makeRepo();
    const service = new MapaUsuariosService(repo, () => now);

    const res = await service.registrarPresenca(
      { usuarioId: "11111111-1111-4111-8111-111111111111", incorporado: true },
      {
        tipo: "heartbeat",
        localizacaoStatus: "DISPONIVEL",
        latitude: -8.0476,
        longitude: -34.877,
      },
    );

    expect(res).toEqual({ registrado: false, motivo: "INCORPORACAO" });
    expect(repo.registrarHeartbeat).not.toHaveBeenCalled();
    expect(repo.marcarOffline).not.toHaveBeenCalled();
  });

  it("persiste coordenadas válidas no heartbeat e preserva última coordenada quando falha", async () => {
    const repo = makeRepo();
    const service = new MapaUsuariosService(repo, () => now);
    const usuarioId = "11111111-1111-4111-8111-111111111111";

    await service.registrarPresenca(
      { usuarioId, incorporado: false },
      {
        tipo: "heartbeat",
        localizacaoStatus: "DISPONIVEL",
        latitude: -8.0476,
        longitude: -34.877,
        precisaoMetros: 18,
      },
    );

    expect(repo.registrarHeartbeat).toHaveBeenCalledWith({
      usuarioId,
      agora: now,
      localizacaoStatus: "DISPONIVEL",
      coordenadas: { latitude: -8.0476, longitude: -34.877, precisaoMetros: 18 },
    });

    await service.registrarPresenca(
      { usuarioId, incorporado: false },
      {
        tipo: "heartbeat",
        localizacaoStatus: "PERMISSAO_NEGADA",
      },
    );

    expect(repo.registrarHeartbeat).toHaveBeenLastCalledWith({
      usuarioId,
      agora: now,
      localizacaoStatus: "PERMISSAO_NEGADA",
      coordenadas: null,
    });
  });

  it("marca offline no evento offline e rejeita coordenadas inválidas", async () => {
    const repo = makeRepo();
    const service = new MapaUsuariosService(repo, () => now);
    const usuarioId = "11111111-1111-4111-8111-111111111111";

    await service.registrarPresenca(
      { usuarioId, incorporado: false },
      { tipo: "offline" },
    );
    expect(repo.marcarOffline).toHaveBeenCalledWith(usuarioId, now);

    await expect(
      service.registrarPresenca(
        { usuarioId, incorporado: false },
        {
          tipo: "heartbeat",
          localizacaoStatus: "DISPONIVEL",
          latitude: 95,
          longitude: -34.877,
        },
      ),
    ).rejects.toThrow();
  });
});
