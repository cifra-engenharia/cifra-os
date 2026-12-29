import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { EntregaNotificacaoService } from "./entregas.service";
import type { EntregaRepository } from "./entregas.repository";

function fixture() {
  let elapsed = 0;
  const entrega = {
    id: randomUUID(),
    execucaoId: randomUUID(),
    email: "congelado@example.test",
    titulo: "Título congelado",
    conteudo: "Conteúdo congelado",
  };
  const repository = {
    adquirir: vi.fn().mockResolvedValue(true),
    liberar: vi.fn(),
    recuperar: vi.fn().mockResolvedValue(0),
    reservar: vi.fn().mockResolvedValueOnce(entrega).mockResolvedValue(null),
    iniciar: vi.fn().mockResolvedValue(true),
    concluir: vi.fn().mockResolvedValue("ENVIADA"),
  };
  const transport = { enviar: vi.fn().mockResolvedValue("ACEITA") };
  const service = new EntregaNotificacaoService(
    repository as EntregaRepository,
    transport,
    () => elapsed,
  );
  return {
    repository,
    transport,
    service,
    entrega,
    advance: (ms: number) => {
      elapsed += ms;
    },
  };
}

describe("processamento de entregas", () => {
  it("inicia os quatro envios do cadastro sem aguardar o agendador ou o fim dos primeiros", async () => {
    const { service, repository, entrega, advance, transport } = fixture();
    const eventoId = randomUUID();
    const fila = Array.from({ length: 4 }, () => ({
      ...entrega,
      id: randomUUID(),
    }));
    repository.reservar
      .mockReset()
      .mockImplementation(async () => fila.shift() ?? null);
    let ativos = 0,
      pico = 0;
    transport.enviar.mockImplementation(async () => {
      pico = Math.max(pico, ++ativos);
      await new Promise((resolve) => setTimeout(resolve, 10));
      advance(1500);
      ativos--;
      return "ACEITA";
    });
    const resultado = await service.processarCadastro(eventoId);
    expect(resultado.enviadas).toBe(4);
    expect(pico).toBe(4);
    expect(repository.adquirir).not.toHaveBeenCalled();
    expect(repository.reservar).toHaveBeenCalledWith({ cadastroId: eventoId });
  });
  it("não envia após perda de autorização", async () => {
    const { repository, transport, service } = fixture();
    repository.iniciar.mockResolvedValue("BLOQUEADA");
    repository.concluir.mockResolvedValue("FALHA");
    expect((await service.processar()).falhas).toBe(1);
    expect(transport.enviar).not.toHaveBeenCalled();
    expect(repository.concluir).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.anything(),
      "DEFINITIVA",
    );
  });
  it("credencial indisponível impede iniciar tentativa e SMTP", async () => {
    const { repository, transport } = fixture();
    const preparar = vi
      .fn()
      .mockRejectedValue(new Error("Credencial indisponível"));
    const service = new EntregaNotificacaoService(
      repository as EntregaRepository,
      { ...transport, preparar },
    );
    await expect(service.processar()).rejects.toThrow(
      "Processamento de notificações indisponível.",
    );
    expect(repository.iniciar).not.toHaveBeenCalled();
    expect(transport.enviar).not.toHaveBeenCalled();
    expect(repository.liberar).toHaveBeenCalled();
  });
  it("resolve novamente a credencial antes de cada tentativa", async () => {
    const { repository, transport, entrega } = fixture();
    repository.reservar
      .mockReset()
      .mockResolvedValueOnce(entrega)
      .mockResolvedValueOnce({ ...entrega, id: randomUUID() })
      .mockResolvedValue(null);
    const first = vi.fn().mockResolvedValue("ACEITA"),
      second = vi.fn().mockResolvedValue("ACEITA");
    const preparar = vi
      .fn()
      .mockResolvedValueOnce({ enviar: first, smtpRevisao: 1 })
      .mockResolvedValueOnce({ enviar: second, smtpRevisao: 2 });
    const service = new EntregaNotificacaoService(
      repository as EntregaRepository,
      { ...transport, preparar },
      () => 0,
    );
    expect((await service.processar()).enviadas).toBe(2);
    expect(preparar).toHaveBeenCalledTimes(2);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
    expect(preparar.mock.invocationCallOrder[0]).toBeLessThan(
      repository.iniciar.mock.invocationCallOrder[0],
    );
  });
  it("preserva apenas código permitido da falha de banco no erro controlado", async () => {
    const { service, repository, transport } = fixture();
    repository.adquirir.mockRejectedValue(
      Object.assign(new Error("senha=bruto"), {
        code: "P2028",
        meta: { password: "segredo" },
      }),
    );
    const failure = await service.processar().catch((error) => error);
    expect(failure).toMatchObject({
      message: "Processamento de notificações indisponível.",
      code: "P2028",
    });
    expect(failure).not.toHaveProperty("cause");
    expect(JSON.stringify(failure)).not.toMatch(/bruto|segredo|password/);
    expect(transport.enviar).not.toHaveBeenCalled();
  });
  it("registra início antes do SMTP e envia somente a mensagem congelada", async () => {
    const { service, repository, transport, entrega } = fixture();
    const result = await service.processar();
    expect(transport.enviar).toHaveBeenCalledWith(entrega);
    expect(repository.iniciar.mock.invocationCallOrder[0]).toBeLessThan(
      transport.enviar.mock.invocationCallOrder[0],
    );
    expect(repository.concluir).toHaveBeenCalledWith(
      entrega.id,
      entrega.execucaoId,
      expect.any(String),
      "ACEITA",
    );
    expect(result).toMatchObject({ enviadas: 1, processadas: 1 });
    expect(repository.liberar).toHaveBeenCalledOnce();
  });
  it.each(["TEMPORARIA", "DEFINITIVA", "INCERTA"] as const)(
    "persiste resultado estruturado %s",
    async (outcome) => {
      const { service, repository, transport } = fixture();
      transport.enviar.mockResolvedValue(outcome);
      repository.concluir.mockResolvedValue(
        outcome === "TEMPORARIA" ? "PENDENTE" : "FALHA",
      );
      await service.processar();
      expect(repository.concluir.mock.calls[0][3]).toBe(outcome);
    },
  );
  it("não envia quando outra execução detém a reserva global", async () => {
    const { service, repository, transport } = fixture();
    repository.adquirir.mockResolvedValue(false);
    expect(await service.processar()).toMatchObject({
      ocupadas: 1,
      processadas: 0,
    });
    expect(transport.enviar).not.toHaveBeenCalled();
    expect(repository.liberar).not.toHaveBeenCalled();
  });
  it("não chama SMTP se o início não foi confirmado no banco", async () => {
    const { service, repository, transport } = fixture();
    repository.iniciar.mockResolvedValue(false);
    await service.processar();
    expect(transport.enviar).not.toHaveBeenCalled();
  });
  it("falha de banco após aceitação preserva reserva para recuperação incerta", async () => {
    const { service, repository, transport } = fixture();
    repository.concluir.mockRejectedValue(new Error("erro bruto com senha"));
    await expect(service.processar()).rejects.toThrow(
      "Processamento de notificações indisponível.",
    );
    expect(transport.enviar).toHaveBeenCalledOnce();
    expect(repository.concluir).toHaveBeenCalledOnce();
    expect(repository.liberar).toHaveBeenCalledOnce();
  });
  it("respeita orçamento de 20s e reserva margem para as transações finais", async () => {
    const { service, transport, repository, advance, entrega } = fixture();
    repository.reservar.mockReset().mockResolvedValue(entrega);
    transport.enviar.mockImplementation(async () => {
      advance(10_000);
      return "ACEITA";
    });
    expect(await service.processar()).toMatchObject({ processadas: 1 });
    expect(transport.enviar).toHaveBeenCalledOnce();
  });
  it("não inicia SMTP se o registro da tentativa consumiu a margem de persistência", async () => {
    const { service, repository, transport, advance } = fixture();
    repository.iniciar.mockImplementation(async () => {
      advance(6_500);
      return true;
    });
    await service.processar();
    expect(transport.enviar).not.toHaveBeenCalled();
  });
  it("inclui aquisição do banco e liberação no orçamento global", async () => {
    const { service, repository, transport, advance } = fixture();
    repository.adquirir.mockImplementation(async () => {
      advance(2_000);
      return true;
    });
    repository.recuperar.mockImplementation(async () => {
      advance(2_000);
      return 0;
    });
    repository.liberar.mockImplementation(async () => {
      advance(2_000);
    });
    await service.processar();
    expect(repository.reservar).not.toHaveBeenCalled();
    expect(transport.enviar).not.toHaveBeenCalled();
    expect(repository.liberar).toHaveBeenCalledOnce();
  });
  it("limita o lote a cinco entregas, incluindo recuperações", async () => {
    const { service, repository, transport, entrega } = fixture();
    repository.reservar.mockReset().mockResolvedValue(entrega);
    repository.recuperar.mockResolvedValue(2);
    expect(await service.processar()).toMatchObject({
      recuperadas: 2,
      processadas: 3,
    });
    expect(transport.enviar).toHaveBeenCalledTimes(3);
  });
  it("processarEvento seleciona somente a ocorrência informada", async () => {
    const { service, repository } = fixture();
    const id = randomUUID();
    await service.processarEvento(id);
    expect(repository.reservar).toHaveBeenCalledWith(expect.any(String), id);
    await expect(service.processarEvento("inválido")).rejects.toThrow();
  });
});
