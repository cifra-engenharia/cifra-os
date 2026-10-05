import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { UsuarioPerfisService } from "./usuario-perfis.service";
import type {
  UsuarioPerfisRepository,
  UsuarioPerfisRecord,
} from "./usuario-perfis.repository";

const id = randomUUID(),
  actorId = randomUUID();
const a = {
  id: randomUUID(),
  nome: "Operador",
  ativo: true,
  versao: 1,
  permissoes: ["rh.cargos.visualizar"],
};
const b = { ...a, id: randomUUID(), nome: "Consulta" };
const inactive = { ...a, id: randomUUID(), nome: "Legado", ativo: false };
function setup(overrides: Partial<UsuarioPerfisRecord> = {}) {
  const user: UsuarioPerfisRecord = {
    id,
    email: "u@example.test",
    tipoUsuario: "REGULAR",
    status: "AGUARDANDO_ACESSO",
    versao: 1,
    perfilIds: [],
    ...overrides,
  };
  const tx = {
    user: vi.fn().mockResolvedValue(user),
    profiles: vi.fn().mockResolvedValue([a, b, inactive]),
    update: vi.fn().mockResolvedValue(true),
    change: vi.fn(),
    audit: vi.fn(),
  };
  const repository = {
    withTransaction: vi.fn(async (fn) => fn(tx)),
  } as unknown as UsuarioPerfisRepository;
  const authorize = vi.fn().mockResolvedValue({ usuarioId: actorId });
  const service = new UsuarioPerfisService(repository, authorize);
  const input = { versao: 1, perfilIds: [a.id] };
  async function save(perfilIds = input.perfilIds) {
    const data = { ...input, perfilIds };
    const preview = await service.preview(id, data);
    return service.save(
      id,
      { ...data, confirmado: true, impacto: preview.impacto },
      randomUUID(),
    );
  }
  return { user, tx, repository, authorize, service, input, save };
}
describe("ADM-009 perfis do usuário", () => {
  it("autoriza todas as operações antes de consultar dados", async () => {
    const { service, authorize, repository } = setup();
    authorize.mockRejectedValue(new Error("negado"));
    await expect(service.read(id)).rejects.toThrow("negado");
    await expect(service.preview(id, {})).rejects.toThrow("negado");
    await expect(service.save(id, {}, randomUUID())).rejects.toThrow("negado");
    expect(
      authorize.mock.calls.every(
        ([p]) => p === "admin.usuarios.gerenciar_perfis",
      ),
    ).toBe(true);
    expect(repository.withTransaction).not.toHaveBeenCalled();
  });
  it("primeiro perfil ativa, sem escrita na prévia, com auditoria e executor confiável", async () => {
    const { service, tx, input, save } = setup();
    const preview = await service.preview(id, input);
    expect(preview.statusDepois).toBe("ATIVO");
    expect(preview.concedidas).toEqual(a.permissoes);
    expect(tx.update).not.toHaveBeenCalled();
    await save();
    expect(tx.change).toHaveBeenCalledWith(id, [a.id], []);
    expect(tx.update).toHaveBeenCalledWith(id, 1, "ATIVO");
    expect(tx.audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId,
        action: "ATRIBUICAO_PERFIL",
        after: { perfilIds: [a.id] },
      }),
    );
    expect(tx.audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ALTERACAO_STATUS",
        after: { status: "ATIVO" },
      }),
    );
  });
  it("último perfil exige confirmação; cancelamento da prévia não escreve", async () => {
    const { service, tx, save } = setup({
      status: "ATIVO",
      perfilIds: [a.id, inactive.id],
    });
    const data = { versao: 1, perfilIds: [inactive.id] };
    const preview = await service.preview(id, data);
    expect(preview.statusDepois).toBe("AGUARDANDO_ACESSO");
    expect(preview.perdidas).toEqual(a.permissoes);
    await expect(
      service.save(id, { ...data, impacto: preview.impacto }, randomUUID()),
    ).rejects.toThrow();
    expect(tx.change).not.toHaveBeenCalled();
    await save([inactive.id]);
    expect(tx.update).toHaveBeenCalledWith(id, 1, "AGUARDANDO_ACESSO");
  });
  it("deduplica seleção e permissões, preserva sobreposição e não grava sem diferenças", async () => {
    const { service, save, tx } = setup({
      status: "ATIVO",
      perfilIds: [a.id, b.id],
    });
    const preview = await service.preview(id, {
      versao: 1,
      perfilIds: [b.id, b.id],
    });
    expect(preview.perfilIds).toEqual([b.id]);
    expect(preview.perdidas).toEqual([]);
    expect(preview.permissoesDepois).toEqual(a.permissoes);
    await save([a.id, b.id, a.id]);
    expect(tx.change).not.toHaveBeenCalled();
    expect(tx.audit).not.toHaveBeenCalled();
  });
  it("não concede acesso por perfil inativo e preserva INATIVO e Admin", async () => {
    const ordinary = setup();
    const preview = await ordinary.service.preview(id, {
      versao: 1,
      perfilIds: [inactive.id],
    });
    expect(preview.statusDepois).toBe("AGUARDANDO_ACESSO");
    expect(preview.permissoesDepois).toEqual([]);
    const blocked = setup({ status: "INATIVO", perfilIds: [a.id] });
    await expect(blocked.save([a.id, b.id])).rejects.toMatchObject({
      code: "USUARIO_INATIVO",
    });
    await blocked.save([]);
    expect(blocked.tx.update).toHaveBeenCalledWith(id, 1, "INATIVO");
    const admin = setup({
      status: "ATIVO",
      tipoUsuario: "ADMIN",
      perfilIds: [a.id],
    });
    await admin.save([]);
    expect(admin.tx.update).toHaveBeenCalledWith(id, 1, "ATIVO");
  });
  it("rejeita versão antiga, perfil inexistente e campos de privilégio", async () => {
    const { service, tx, input } = setup();
    for (const data of [
      { ...input, versao: 2 },
      { ...input, perfilIds: [randomUUID()] },
      { ...input, tipoUsuario: "ADMIN" },
      { ...input, actorId },
    ]) {
      await expect(service.preview(id, data)).rejects.toThrow();
    }
    tx.user.mockResolvedValueOnce(null);
    await expect(service.read(id)).rejects.toMatchObject({
      code: "NAO_ENCONTRADO",
    });
    expect(tx.change).not.toHaveBeenCalled();
  });
  it("rejeita confirmação obsoleta após alteração do perfil", async () => {
    const { service, tx, input } = setup();
    const preview = await service.preview(id, input);
    tx.profiles.mockResolvedValueOnce([
      { ...a, ativo: false, versao: 2 },
      b,
      inactive,
    ]);
    await expect(
      service.save(
        id,
        { ...input, confirmado: true, impacto: preview.impacto },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "IMPACTO_ALTERADO" });
    expect(tx.change).not.toHaveBeenCalled();
  });
});
