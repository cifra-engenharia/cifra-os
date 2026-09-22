import { randomUUID } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import type { ApplicationSessionRecord } from "./session-policy.repository";
import {
  EnforceSessionPolicyService,
  SessionPolicyError,
} from "./session-policy.service";

const sessionId = randomUUID();
const usuarioId = randomUUID();
const now = new Date("2026-09-21T12:00:00.000Z");
const claims = {
  session_id: sessionId,
  iat: Math.floor(new Date("2026-09-21T08:00:00.000Z").getTime() / 1_000),
};

function setup(current: ApplicationSessionRecord | null) {
  const repository = {
    find: vi.fn().mockResolvedValue(current),
    create: vi.fn(async (input: ApplicationSessionRecord) => input),
    touch: vi.fn(),
  };
  const policyProvider = {
    getSessionPolicy: vi.fn().mockResolvedValue({
      timeoutInatividadeMinutos: 240,
      duracaoMaximaHoras: 8,
    }),
  };
  return {
    repository,
    policyProvider,
    service: new EnforceSessionPolicyService(
      repository,
      policyProvider,
      () => now,
    ),
  };
}

describe("EnforceSessionPolicyService", () => {
  it("captura a política somente ao iniciar uma nova sessão", async () => {
    const { service, repository, policyProvider } = setup(null);

    await service.execute({ claims, usuarioId, iniciarSessao: true });

    expect(repository.create).toHaveBeenCalledWith({
      sessionId,
      usuarioId,
      iniciadaEm: new Date("2026-09-21T08:00:00.000Z"),
      ultimaAtividadeEm: now,
      timeoutInatividadeMinutos: 240,
      duracaoMaximaHoras: 8,
    });
    expect(policyProvider.getSessionPolicy).toHaveBeenCalledOnce();
  });

  it("não cria snapshot fora do fluxo de login", async () => {
    const { service, repository, policyProvider } = setup(null);

    await expect(
      service.execute({ claims, usuarioId, iniciarSessao: false }),
    ).rejects.toBeInstanceOf(SessionPolicyError);

    expect(repository.create).not.toHaveBeenCalled();
    expect(policyProvider.getSessionPolicy).not.toHaveBeenCalled();
  });

  it("preserva a política capturada e atualiza a atividade", async () => {
    const current = {
      sessionId,
      usuarioId,
      iniciadaEm: new Date("2026-09-21T08:00:00.000Z"),
      ultimaAtividadeEm: new Date("2026-09-21T11:30:00.000Z"),
      timeoutInatividadeMinutos: 60,
      duracaoMaximaHoras: 8,
    };
    const { service, repository, policyProvider } = setup(current);

    await service.execute({ claims, usuarioId, iniciarSessao: false });

    expect(policyProvider.getSessionPolicy).not.toHaveBeenCalled();
    expect(repository.touch).toHaveBeenCalledWith(sessionId, now);
  });

  it.each([
    {
      iniciadaEm: "2026-09-21T08:00:00.000Z",
      ultimaAtividadeEm: "2026-09-21T08:00:00.000Z",
      timeoutInatividadeMinutos: 240,
      duracaoMaximaHoras: 8,
    },
    {
      iniciadaEm: "2026-09-21T04:00:00.000Z",
      ultimaAtividadeEm: "2026-09-21T11:59:00.000Z",
      timeoutInatividadeMinutos: 240,
      duracaoMaximaHoras: 8,
    },
  ])("bloqueia no limite de inatividade ou duração absoluta", async (value) => {
    const { service, repository } = setup({
      sessionId,
      usuarioId,
      iniciadaEm: new Date(value.iniciadaEm),
      ultimaAtividadeEm: new Date(value.ultimaAtividadeEm),
      timeoutInatividadeMinutos: value.timeoutInatividadeMinutos,
      duracaoMaximaHoras: value.duracaoMaximaHoras,
    });

    await expect(
      service.execute({ claims, usuarioId, iniciarSessao: false }),
    ).rejects.toBeInstanceOf(SessionPolicyError);
    expect(repository.touch).not.toHaveBeenCalled();
  });
});
