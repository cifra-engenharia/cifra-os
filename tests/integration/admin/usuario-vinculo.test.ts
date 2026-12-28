import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import { UsuarioVinculoService } from "@/modules/admin/usuarios/usuario-vinculo.service";
import { PrismaVinculoRepository } from "@/modules/admin/usuarios/usuario-vinculo.repository";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const [actorId, id, other] = [randomUUID(), randomUUID(), randomUUID()];
const employees = [randomUUID(), randomUUID()];
const users = [actorId, id, other];
const auth = { read: vi.fn(), write: vi.fn() };
const service = new UsuarioVinculoService(
  new PrismaVinculoRepository(db),
  auth,
);
function save(target: string, versao: number, funcionarioId: string | null) {
  return service.save({
    actorId,
    id: target,
    versao,
    funcionarioId,
    requestId: randomUUID(),
  });
}
beforeAll(async () => {
  await db.usuario.createMany({
    data: users.map((uid) => ({
      id: uid,
      authUserId: randomUUID(),
      email: uid + "@cifraengenharia.com.br",
      tipoUsuario: uid === actorId ? ("ADMIN" as const) : ("REGULAR" as const),
      status: "INATIVO" as const,
    })),
  });
  for (const uid of employees)
    await db.funcionario.create({
      data: {
        ...createFuncionarioPessoaData(),
        id: uid,
        cpf: String(parseInt(uid.slice(0, 8), 16)).padStart(11, "0"),
      },
    });
});
afterAll(async () => {
  await db.auditoria.deleteMany({ where: { entidadeId: { in: users } } });
  await db.usuario.deleteMany({ where: { id: { in: users } } });
  await db.funcionario.deleteMany({ where: { id: { in: employees } } });
  await db.$disconnect();
});
it("protege Admin, impede duplicação e audita vínculo, troca e remoção", async () => {
  await expect(save(actorId, 1, employees[0])).rejects.toMatchObject({
    code: "ADMIN",
  });
  await expect(save(id, 1, randomUUID())).rejects.toMatchObject({
    code: "AUSENTE",
  });
  auth.read.mockResolvedValue({ funcionarioId: null, administrado: false });
  await save(id, 1, employees[0]);
  await expect(save(other, 1, employees[0])).rejects.toMatchObject({
    code: "OCUPADO",
  });
  await expect(save(id, 1, null)).rejects.toMatchObject({ code: "CONFLITO" });
  auth.read.mockResolvedValue({
    funcionarioId: employees[0],
    administrado: true,
  });
  await save(id, 2, employees[1]);
  auth.read.mockResolvedValue({
    funcionarioId: employees[1],
    administrado: true,
  });
  await save(id, 3, null);
  expect(await db.usuario.findUnique({ where: { id } })).toMatchObject({
    versao: 4,
    funcionarioId: null,
    status: "INATIVO",
  });
  expect(
    (
      await db.auditoria.findMany({
        where: { entidadeId: id },
        orderBy: { versaoEntidade: "asc" },
      })
    ).map((a) => a.dadosNovos),
  ).toEqual([...employees, null].map((funcionarioId) => ({ funcionarioId })));
});
it("desfaz a gravação local se o provedor recusar a mudança", async () => {
  auth.read.mockResolvedValue({ funcionarioId: null, administrado: false });
  auth.write.mockRejectedValueOnce(new Error("offline"));
  await expect(save(other, 1, employees[0])).rejects.toThrow();
  expect(await db.usuario.findUnique({ where: { id: other } })).toMatchObject({
    versao: 1,
    funcionarioId: null,
  });
  expect(await db.auditoria.count({ where: { entidadeId: other } })).toBe(0);
});

it("restaura o vínculo anterior quando o Auth gravou mas a resposta se perdeu", async () => {
  const previous = { funcionarioId: null, administrado: false };
  auth.read.mockResolvedValueOnce(previous).mockResolvedValueOnce({
    funcionarioId: employees[1],
    administrado: true,
  });
  auth.write.mockRejectedValueOnce(new Error("timeout"));
  await expect(save(other, 1, employees[1])).rejects.toThrow("timeout");
  expect(auth.write).toHaveBeenLastCalledWith(
    expect.objectContaining({ funcionarioId: null }),
    previous,
  );
  expect(await db.usuario.findUnique({ where: { id: other } })).toMatchObject({
    versao: 1,
    funcionarioId: null,
  });
});
