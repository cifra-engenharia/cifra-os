import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

import { prismaTest as prisma } from "@/core/database/prisma-test";
import { PrismaMapaUsuariosRepository } from "@/modules/mapa-usuarios/mapa-usuarios.repository";
import { MapaUsuariosService } from "@/modules/mapa-usuarios/mapa-usuarios.service";
import { PrismaUsuarioTelefoneRepository } from "@/modules/admin/usuarios/usuario-telefone.repository";
import { UsuarioTelefoneService } from "@/modules/admin/usuarios/usuario-telefone.service";

import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const schema = new URL(process.env.TEST_DATABASE_URL!).searchParams.get(
  "schema",
);

const createdUserIds: string[] = [];
const createdFuncionarioIds: string[] = [];

function randomCpf() {
  return String(Math.floor(10_000_000_000 + Math.random() * 89_999_999_999));
}

async function createRegularUser(input: {
  nome: string;
  status: "ATIVO" | "INATIVO" | "AGUARDANDO_ACESSO";
  telefoneFuncional?: string | null;
}) {
  const funcionario = await prisma.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      nome: input.nome,
      cpf: randomCpf(),
    },
    select: { id: true },
  });
  createdFuncionarioIds.push(funcionario.id);

  const user = await prisma.usuario.create({
    data: {
      authUserId: randomUUID(),
      funcionarioId: funcionario.id,
      email: `mapa-${randomUUID()}@cifraengenharia.com.br`,
      telefoneFuncional: input.telefoneFuncional ?? null,
      tipoUsuario: "REGULAR",
      status: input.status,
    },
    select: { id: true, authUserId: true, versao: true },
  });
  createdUserIds.push(user.id);
  return { ...user, funcionarioId: funcionario.id };
}

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await prisma.auditoria.deleteMany({
      where: { entidadeId: { in: createdUserIds } },
    });
    await prisma.usuario.deleteMany({
      where: { id: { in: createdUserIds } },
    });
  }
  if (createdFuncionarioIds.length > 0) {
    await prisma.vinculoFuncionario.deleteMany({
      where: { funcionarioId: { in: createdFuncionarioIds } },
    });
    await prisma.funcionario.deleteMany({
      where: { id: { in: createdFuncionarioIds } },
    });
  }
  await prisma.$disconnect();
});

describe("Mapa de usuários, presença e telefone funcional (integração)", () => {
  it("inclui aniversariantes com vínculo ativo mesmo sem conta", async () => {
    const repo = new PrismaMapaUsuariosRepository(prisma);
    const nome = "Bia " + randomUUID();
    const pessoa = await prisma.funcionario.create({
      data: {
        ...createFuncionarioPessoaData(),
        nome,
        cpf: randomCpf(),
        dataNascimento: new Date("1990-12-15"),
      },
    });
    createdFuncionarioIds.push(pessoa.id);
    await prisma.vinculoFuncionario.create({
      data: {
        funcionarioId: pessoa.id,
        codigo: randomUUID(),
        dataAdmissao: new Date("2024-01-01"),
      },
    });
    const pessoas = await repo.listarAniversariantes(12);
    expect(pessoas.filter((row) => row.nome === nome)).toEqual([
      { nome, fotoId: null, dia: 15, mes: 12 },
    ]);
  });

  it("exige vínculo ativo e só exibe foto autorizada de conta ativa", async () => {
    const repo = new PrismaMapaUsuariosRepository(prisma);
    const nome = "Ana " + randomUUID();
    const user = await createRegularUser({ nome, status: "ATIVO" });
    const dados = () =>
      repo
        .listarAniversariantes(2)
        .then((rows) => rows.filter((row) => row.nome === nome));
    await prisma.funcionario.update({
      where: { id: user.funcionarioId },
      data: { dataNascimento: new Date("2000-02-29") },
    });
    expect(await dados()).toEqual([]);
    const vinculo = await prisma.vinculoFuncionario.create({
      data: {
        funcionarioId: user.funcionarioId,
        codigo: randomUUID(),
        dataAdmissao: new Date("2024-01-01"),
      },
    });
    expect(await dados()).toEqual([{ nome, fotoId: null, dia: 29, mes: 2 }]);
    expect(await repo.listarAniversariantes(3)).not.toContainEqual(
      expect.objectContaining({ nome }),
    );
    await prisma.usuario.update({
      where: { id: user.id },
      data: { exibirFoto: true },
    });
    expect(await dados()).toEqual([{ nome, fotoId: user.id, dia: 29, mes: 2 }]);
    await prisma.usuario.update({
      where: { id: user.id },
      data: { status: "INATIVO" },
    });
    expect(await dados()).toEqual([{ nome, fotoId: null, dia: 29, mes: 2 }]);
    await prisma.usuario.update({
      where: { id: user.id },
      data: { status: "ATIVO" },
    });
    await prisma.vinculoFuncionario.update({
      where: { id: vinculo.id },
      data: { dataDesligamento: new Date() },
    });
    expect(await dados()).toEqual([]);
  });
  it("habilita RLS em presencas_usuarios sem policies diretas", async () => {
    const targetSchema = schema ?? "public";
    const rows = await prisma.$queryRaw<Array<{ relrowsecurity: boolean }>>`
      SELECT c.relrowsecurity
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = ${targetSchema}
        AND c.relname = 'presencas_usuarios'
    `;
    expect(rows).toEqual([{ relrowsecurity: true }]);

    const policies = await prisma.$queryRaw<Array<{ policyname: string }>>`
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = ${targetSchema}
        AND tablename = 'presencas_usuarios'
    `;
    expect(policies).toEqual([]);
  });

  it("lista apenas REGULAR + ATIVO (exclui ADMIN e INATIVO), preserva última localização e atualiza telefone funcional com auditoria", async () => {
    const agora = new Date();
    const ativoOnline = await createRegularUser({
      nome: "Zuleide Mapa Online",
      status: "ATIVO",
      telefoneFuncional: "(81) 99123-4567",
    });
    const ativoSemLocal = await createRegularUser({
      nome: "Zuleide Mapa Sem Local",
      status: "ATIVO",
    });
    const inativo = await createRegularUser({
      nome: "Zuleide Mapa Inativo",
      status: "INATIVO",
    });

    // Cria sessão ativa válida para o usuário online.
    await prisma.sessaoAplicacao.create({
      data: {
        sessionId: randomUUID(),
        usuarioId: ativoOnline.id,
        iniciadaEm: agora,
        ultimaAtividadeEm: agora,
        timeoutInatividadeMinutos: 30,
        duracaoMaximaHoras: 12,
      },
    });

    const repo = new PrismaMapaUsuariosRepository(prisma);
    const service = new MapaUsuariosService(repo, () => agora);

    // 1. Envia heartbeat com localização válida.
    await service.registrarPresenca(
      { usuarioId: ativoOnline.id, incorporado: false },
      {
        tipo: "heartbeat",
        localizacaoStatus: "DISPONIVEL",
        latitude: -8.0476,
        longitude: -34.877,
        precisaoMetros: 12,
      },
    );

    // 2. Depois simula permissão negada -> continua online e preserva última coordenada!
    await service.registrarPresenca(
      { usuarioId: ativoOnline.id, incorporado: false },
      {
        tipo: "heartbeat",
        localizacaoStatus: "PERMISSAO_NEGADA",
      },
    );

    const listagem = await service.listar();
    const ids = new Set(listagem.usuarios.map((u) => u.id));

    expect(ids.has(ativoOnline.id)).toBe(true);
    expect(ids.has(ativoSemLocal.id)).toBe(true);
    expect(ids.has(inativo.id)).toBe(false);

    // Garante que nenhuma conta ADMIN entrou na listagem.
    const admins = await prisma.usuario.findMany({
      where: { tipoUsuario: "ADMIN" },
      select: { id: true },
    });
    for (const admin of admins) {
      expect(ids.has(admin.id)).toBe(false);
    }

    const itemOnline = listagem.usuarios.find((u) => u.id === ativoOnline.id)!;
    expect(itemOnline.online).toBe(true);
    expect(itemOnline.latitude).toBeCloseTo(-8.0476, 4);
    expect(itemOnline.longitude).toBeCloseTo(-34.877, 4);
    expect(itemOnline.telefoneFuncional).toBe("(81) 99123-4567");

    const itemSemLocal = listagem.usuarios.find(
      (u) => u.id === ativoSemLocal.id,
    )!;
    expect(itemSemLocal.online).toBe(false);
    expect(itemSemLocal.latitude).toBeNull();
    expect(itemSemLocal.longitude).toBeNull();

    // 3. Marca offline -> muda para offline mas preserva a última localização!
    await service.registrarPresenca(
      { usuarioId: ativoOnline.id, incorporado: false },
      { tipo: "offline" },
    );
    const aposOffline = await service.listar();
    const itemOffline = aposOffline.usuarios.find(
      (u) => u.id === ativoOnline.id,
    )!;
    expect(itemOffline.online).toBe(false);
    expect(itemOffline.latitude).toBeCloseTo(-8.0476, 4);

    // 4. Atualiza telefone funcional com auditoria na mesma transação.
    const telefoneService = new UsuarioTelefoneService(
      new PrismaUsuarioTelefoneRepository(prisma),
    );
    const requestId = randomUUID();
    const updated = await telefoneService.save({
      id: ativoSemLocal.id,
      actorId: ativoOnline.id,
      requestId,
      versao: ativoSemLocal.versao,
      telefoneFuncional: "(81) 99888-7766",
    });
    expect(updated.telefoneFuncional).toBe("(81) 99888-7766");
    expect(updated.versao).toBe(ativoSemLocal.versao + 1);

    const audit = await prisma.auditoria.findFirst({
      where: {
        entidade: "USUARIO",
        entidadeId: ativoSemLocal.id,
        requestId,
      },
    });
    expect(audit).not.toBeNull();
  });
});
