import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { PerfilService } from "./perfis.service";
import type { PerfilRepository } from "./perfis.repository";

const id = randomUUID();
const permission = {
  id: randomUUID(),
  codigo: "admin.perfis.visualizar",
  descricao: "Visualizar perfis",
};
function setup() {
  const tx = {
    find: vi
      .fn()
      .mockResolvedValue({ id, nome: "Operador", ativo: true, versao: 1 }),
    catalog: vi.fn().mockResolvedValue([permission]),
    permissions: vi.fn().mockResolvedValue([]),
    permissionUsers: vi.fn().mockResolvedValue([]),
    update: vi.fn().mockResolvedValue({ id, versao: 2 }),
    changePermissions: vi.fn(),
    audit: vi.fn(),
  };
  const authorize = vi.fn().mockResolvedValue({ usuarioId: randomUUID() });
  const repository = {
    withTransaction: vi.fn(async (fn) => fn(tx)),
  } as unknown as PerfilRepository;
  return {
    tx,
    authorize,
    repository,
    service: new PerfilService(repository, authorize),
  };
}
describe("permissões do perfil", () => {
  it("autoriza consulta, prévia e gravação antes de ler dados", async () => {
    const { service, authorize, repository } = setup();
    authorize.mockRejectedValue(new Error("negado"));
    await expect(service.permissions(id)).rejects.toThrow("negado");
    await expect(service.previewPermissions(id, {})).rejects.toThrow("negado");
    await expect(
      service.changePermissions(id, {}, randomUUID()),
    ).rejects.toThrow("negado");
    expect(
      authorize.mock.calls.every(
        ([code]) => code === "admin.perfis.gerenciar_permissoes",
      ),
    ).toBe(true);
    expect(repository.withTransaction).not.toHaveBeenCalled();
  });
  it("adiciona com confirmação, audita só diferenças e não escreve na prévia", async () => {
    const { service, tx } = setup();
    const data = { versao: 1, codigos: [permission.codigo] };
    const preview = await service.previewPermissions(id, data);
    expect(preview.adicionadas).toEqual([permission.codigo]);
    expect(preview.usuarios).toEqual([]);
    expect(tx.update).not.toHaveBeenCalled();
    await expect(
      service.changePermissions(id, data, randomUUID()),
    ).rejects.toThrow();
    const requestId = randomUUID();
    await service.changePermissions(
      id,
      { ...data, confirmado: true, impacto: preview.impacto },
      requestId,
    );
    expect(tx.changePermissions).toHaveBeenCalledWith(id, [permission.id], []);
    expect(tx.audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ALTERACAO_PERMISSOES",
        before: { permissaoIds: [] },
        after: { permissaoIds: [permission.id] },
        requestId,
      }),
    );
  });
  it("rejeita códigos inválidos, duplicados, versão antiga e campos extras", async () => {
    const { service, tx } = setup();
    for (const raw of [
      { versao: 1, codigos: ["admin.inventado"] },
      { versao: 1, codigos: [permission.codigo, permission.codigo] },
      { versao: 0, codigos: [] },
      { versao: 1, codigos: [], actorId: id },
    ])
      await expect(service.previewPermissions(id, raw)).rejects.toThrow();
    await expect(
      service.previewPermissions(id, { versao: 2, codigos: [] }),
    ).rejects.toMatchObject({ code: "CONFLITO" });
    expect(tx.changePermissions).not.toHaveBeenCalled();
  });
  it("recusa prévia obsoleta após mudança nos usuários", async () => {
    const { service, tx } = setup();
    const data = { versao: 1, codigos: [permission.codigo] };
    const preview = await service.previewPermissions(id, data);
    tx.permissionUsers.mockResolvedValue([
      {
        id: randomUUID(),
        email: "user@example.test",
        status: "ATIVO",
        tipoUsuario: "REGULAR",
        versao: 1,
        perfis: [],
      },
    ]);
    await expect(
      service.changePermissions(
        id,
        { ...data, confirmado: true, impacto: preview.impacto },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "IMPACTO_ALTERADO" });
    expect(tx.changePermissions).not.toHaveBeenCalled();
  });
});
