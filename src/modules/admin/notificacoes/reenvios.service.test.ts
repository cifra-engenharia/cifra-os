import { describe, expect, it, vi } from "vitest";
import { ReenvioService } from "./reenvios.service";
import type {
  ReenvioRepository,
  ReenvioTransaction,
} from "./reenvios.contracts";

const id = "10000000-0000-4000-8000-000000000001";
const actor = "10000000-0000-4000-8000-000000000002";
const input = {
  id,
  ultimaTentativa: 3,
  confirmado: true,
  conferencia: "",
  aceitaRisco: false,
};
function setup(resultado = "DEFINITIVA", status = "FALHA") {
  const item = {
    id,
    status,
    resultado,
    tentativas: 3,
    destinatario: { canal: "EMAIL", email: "teste@example.test" },
  };
  const tx = {
    read: vi.fn().mockResolvedValue(item),
    existing: vi.fn().mockResolvedValue(null),
    schedule: vi.fn().mockResolvedValue({ id }),
  };
  const repo = {
    withEntrega: vi.fn(async (_id, _key, fn) =>
      fn(tx as unknown as ReenvioTransaction),
    ),
    list: vi.fn(),
    detail: vi.fn(),
  };
  const authorize = vi.fn().mockResolvedValue({ usuarioId: actor });
  return {
    tx,
    repo,
    authorize,
    service: new ReenvioService(
      repo as unknown as ReenvioRepository,
      authorize,
    ),
  };
}
describe("autorização manual de reenvio", () => {
  it("autoriza no servidor antes de consultar ou alterar", async () => {
    const { service, authorize, repo } = setup();
    authorize.mockRejectedValue(new Error("negado"));
    await expect(service.list({})).rejects.toThrow("negado");
    await expect(service.detail(id)).rejects.toThrow("negado");
    await expect(service.schedule(id, input, id)).rejects.toThrow("negado");
    expect(repo.withEntrega).not.toHaveBeenCalled();
    expect(repo.list).not.toHaveBeenCalled();
    expect(repo.detail).not.toHaveBeenCalled();
  });
  it("agenda exatamente uma autorização com executor confiável", async () => {
    const { service, tx } = setup();
    await service.schedule(id, input, id);
    expect(tx.schedule).toHaveBeenCalledWith(
      expect.objectContaining({
        executorId: actor,
        entregaId: id,
        numero: 4,
        requestId: id,
      }),
    );
  });
  it.each(["INCERTA", "INTERROMPIDA"])(
    "%s exige conferência e aceite",
    async (resultado) => {
      const { service, tx } = setup(resultado);
      await expect(service.schedule(id, input, id)).rejects.toMatchObject({
        code: "CONFERENCIA",
      });
      await expect(
        service.schedule(
          id,
          { ...input, conferencia: "Conferido com destinatário" },
          id,
        ),
      ).rejects.toMatchObject({ code: "CONFERENCIA" });
      await service.schedule(
        id,
        {
          ...input,
          conferencia: "Conferido com destinatário",
          aceitaRisco: true,
        },
        id,
      );
      expect(tx.schedule).toHaveBeenCalledOnce();
    },
  );
  it.each(["PENDENTE", "PROCESSANDO", "ENVIADA", "CANCELADA"])(
    "recusa estado %s",
    async (status) => {
      const { service } = setup("DEFINITIVA", status);
      await expect(service.schedule(id, input, id)).rejects.toMatchObject({
        code: "CONFLITO",
      });
    },
  );
  it("recusa tentativa desatualizada e confirmação ausente", async () => {
    const { service } = setup();
    await expect(
      service.schedule(id, { ...input, ultimaTentativa: 2 }, id),
    ).rejects.toMatchObject({ code: "CONFLITO" });
    await expect(
      service.schedule(id, { ...input, confirmado: false }, id),
    ).rejects.toThrow();
  });
  it("repetição devolve autorização anterior, sem reagendar", async () => {
    const { service, tx } = setup("ACEITA", "ENVIADA");
    const previous = { ...input, entregaId: id, executorId: actor, numero: 4 };
    tx.existing.mockResolvedValue(previous);
    expect(await service.schedule(id, input, id)).toBe(previous);
    expect(tx.schedule).not.toHaveBeenCalled();
    await expect(
      service.schedule(id, { ...input, conferencia: "outro conteúdo" }, id),
    ).rejects.toMatchObject({ code: "CONFLITO" });
  });
});
