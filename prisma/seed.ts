import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

config({ path: ".env.local" });

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DIRECT_URL ou DATABASE_URL deve ser definida para executar o seed.",
  );
}

const adapter = new PrismaPg({ connectionString }, { schema: "public" });
const prisma = new PrismaClient({ adapter });

const estados = [
  { uf: "AC", nome: "Acre", codigoIbge: "12" },
  { uf: "AL", nome: "Alagoas", codigoIbge: "27" },
  { uf: "AP", nome: "Amapá", codigoIbge: "16" },
  { uf: "AM", nome: "Amazonas", codigoIbge: "13" },
  { uf: "BA", nome: "Bahia", codigoIbge: "29" },
  { uf: "CE", nome: "Ceará", codigoIbge: "23" },
  { uf: "DF", nome: "Distrito Federal", codigoIbge: "53" },
  { uf: "ES", nome: "Espírito Santo", codigoIbge: "32" },
  { uf: "GO", nome: "Goiás", codigoIbge: "52" },
  { uf: "MA", nome: "Maranhão", codigoIbge: "21" },
  { uf: "MT", nome: "Mato Grosso", codigoIbge: "51" },
  { uf: "MS", nome: "Mato Grosso do Sul", codigoIbge: "50" },
  { uf: "MG", nome: "Minas Gerais", codigoIbge: "31" },
  { uf: "PA", nome: "Pará", codigoIbge: "15" },
  { uf: "PB", nome: "Paraíba", codigoIbge: "25" },
  { uf: "PR", nome: "Paraná", codigoIbge: "41" },
  { uf: "PE", nome: "Pernambuco", codigoIbge: "26" },
  { uf: "PI", nome: "Piauí", codigoIbge: "22" },
  { uf: "RJ", nome: "Rio de Janeiro", codigoIbge: "33" },
  { uf: "RN", nome: "Rio Grande do Norte", codigoIbge: "24" },
  { uf: "RS", nome: "Rio Grande do Sul", codigoIbge: "43" },
  { uf: "RO", nome: "Rondônia", codigoIbge: "11" },
  { uf: "RR", nome: "Roraima", codigoIbge: "14" },
  { uf: "SC", nome: "Santa Catarina", codigoIbge: "42" },
  { uf: "SP", nome: "São Paulo", codigoIbge: "35" },
  { uf: "SE", nome: "Sergipe", codigoIbge: "28" },
  { uf: "TO", nome: "Tocantins", codigoIbge: "17" },
] as const;

const permissoes = [
  {
    codigo: "licitacoes.clientes.visualizar",
    descricao: "Visualizar clientes de Licitações.",
  },
  {
    codigo: "licitacoes.clientes.criar",
    descricao: "Criar clientes de Licitações.",
  },
  {
    codigo: "licitacoes.clientes.editar",
    descricao: "Editar clientes de Licitações.",
  },
  {
    codigo: "licitacoes.clientes.inativar",
    descricao: "Inativar clientes de Licitações.",
  },
  {
    codigo: "licitacoes.clientes.reativar",
    descricao: "Reativar clientes de Licitações.",
  },
  {
    codigo: "licitacoes.contratos.visualizar",
    descricao: "Visualizar contratos.",
  },
  { codigo: "licitacoes.contratos.criar", descricao: "Criar contratos." },
  { codigo: "licitacoes.contratos.editar", descricao: "Editar contratos." },
  {
    codigo: "licitacoes.contratos.visualizar_valores",
    descricao: "Visualizar valores contratuais.",
  },
  {
    codigo: "licitacoes.contratos.editar_valor",
    descricao: "Editar valor contratual.",
  },
  { codigo: "licitacoes.contratos.inativar", descricao: "Inativar contratos." },
  {
    codigo: "licitacoes.contratos.reativar",
    descricao: "Reativar contratos e ajustar o código no fluxo.",
  },
  {
    codigo: "licitacoes.configuracoes_vigencia.visualizar",
    descricao: "Visualizar configuração global de vigência.",
  },
  {
    codigo: "licitacoes.configuracoes_vigencia.editar",
    descricao: "Editar configuração global de vigência.",
  },
  {
    codigo: "auditoria.visualizar_licitacoes",
    descricao: "Visualizar e exportar auditoria de Licitações.",
  },
  {
    codigo: "rh.funcionarios.visualizar",
    descricao: "Visualizar funcionários e CPF completo.",
  },
  { codigo: "rh.funcionarios.criar", descricao: "Criar funcionários." },
  { codigo: "rh.funcionarios.editar", descricao: "Editar funcionários." },
  { codigo: "rh.funcionarios.inativar", descricao: "Inativar funcionários." },
  { codigo: "rh.funcionarios.reativar", descricao: "Reativar funcionários." },
  {
    codigo: "rh.funcionarios.importar",
    descricao: "Importar funcionários por CSV.",
  },
  { codigo: "rh.funcionarios.exportar", descricao: "Exportar funcionários." },
  { codigo: "rh.cargos.visualizar", descricao: "Visualizar cargos." },
  { codigo: "rh.cargos.criar", descricao: "Criar cargos." },
  { codigo: "rh.cargos.editar", descricao: "Editar cargos." },
  { codigo: "rh.cargos.inativar", descricao: "Inativar cargos." },
  { codigo: "rh.cargos.reativar", descricao: "Reativar cargos." },
  {
    codigo: "auditoria.visualizar_rh",
    descricao: "Visualizar e exportar auditoria de RH.",
  },
  {
    codigo: "admin.usuarios.visualizar",
    descricao: "Visualizar usuários do ERP.",
  },
  { codigo: "admin.usuarios.ativar", descricao: "Ativar usuários." },
  { codigo: "admin.usuarios.inativar", descricao: "Inativar usuários." },
  {
    codigo: "admin.usuarios.atribuir_perfis",
    descricao: "Atribuir e remover perfis dos usuários.",
  },
  { codigo: "admin.perfis.visualizar", descricao: "Visualizar perfis." },
  { codigo: "admin.perfis.criar", descricao: "Criar perfis." },
  { codigo: "admin.perfis.editar", descricao: "Editar perfis." },
  { codigo: "admin.perfis.inativar", descricao: "Inativar perfis." },
  { codigo: "admin.perfis.reativar", descricao: "Reativar perfis." },
  {
    codigo: "admin.perfis.atribuir_permissoes",
    descricao: "Atribuir e remover permissões dos perfis.",
  },
  {
    codigo: "admin.permissoes.visualizar",
    descricao: "Visualizar o catálogo de permissões.",
  },
  {
    codigo: "admin.alertas.visualizar",
    descricao: "Visualizar pendências administrativas.",
  },
  {
    codigo: "admin.alertas.configurar",
    descricao: "Configurar destinatários dos alertas.",
  },
  {
    codigo: "admin.usuarios.redefinir_senha_admin",
    descricao: "Redefinir a senha da única conta Admin.",
  },
  {
    codigo: "auditoria.visualizar_admin",
    descricao: "Visualizar e exportar auditoria administrativa.",
  },
] as const;

const perfis = [
  {
    nome: "Consulta Licitações",
    descricao: "Perfil inicial do ERP CIFRA.",
    permissoes: [
      "licitacoes.clientes.visualizar",
      "licitacoes.contratos.visualizar",
      "licitacoes.contratos.visualizar_valores",
      "licitacoes.configuracoes_vigencia.visualizar",
    ],
  },
  {
    nome: "Operador Licitações",
    descricao: "Perfil inicial do ERP CIFRA.",
    permissoes: [
      "licitacoes.clientes.visualizar",
      "licitacoes.clientes.criar",
      "licitacoes.clientes.editar",
      "licitacoes.contratos.visualizar",
      "licitacoes.contratos.criar",
      "licitacoes.contratos.editar",
      "licitacoes.contratos.visualizar_valores",
      "licitacoes.contratos.editar_valor",
    ],
  },
  {
    nome: "Gestor Licitações",
    descricao: "Perfil inicial do ERP CIFRA.",
    permissoes: [
      "licitacoes.clientes.visualizar",
      "licitacoes.clientes.criar",
      "licitacoes.clientes.editar",
      "licitacoes.clientes.inativar",
      "licitacoes.clientes.reativar",
      "licitacoes.contratos.visualizar",
      "licitacoes.contratos.criar",
      "licitacoes.contratos.editar",
      "licitacoes.contratos.visualizar_valores",
      "licitacoes.contratos.editar_valor",
      "licitacoes.contratos.inativar",
      "licitacoes.contratos.reativar",
      "licitacoes.configuracoes_vigencia.visualizar",
      "licitacoes.configuracoes_vigencia.editar",
      "auditoria.visualizar_licitacoes",
    ],
  },
  {
    nome: "Consulta RH",
    descricao: "Perfil inicial do ERP CIFRA.",
    permissoes: ["rh.funcionarios.visualizar", "rh.cargos.visualizar"],
  },
  {
    nome: "Operador RH",
    descricao: "Perfil inicial do ERP CIFRA.",
    permissoes: [
      "rh.funcionarios.visualizar",
      "rh.funcionarios.criar",
      "rh.funcionarios.editar",
      "rh.funcionarios.inativar",
      "rh.funcionarios.reativar",
      "rh.funcionarios.importar",
      "rh.funcionarios.exportar",
      "rh.cargos.visualizar",
      "rh.cargos.criar",
      "rh.cargos.editar",
    ],
  },
  {
    nome: "Gestor RH",
    descricao: "Perfil inicial do ERP CIFRA.",
    permissoes: [
      "rh.funcionarios.visualizar",
      "rh.funcionarios.criar",
      "rh.funcionarios.editar",
      "rh.funcionarios.inativar",
      "rh.funcionarios.reativar",
      "rh.funcionarios.importar",
      "rh.funcionarios.exportar",
      "rh.cargos.visualizar",
      "rh.cargos.criar",
      "rh.cargos.editar",
      "rh.cargos.inativar",
      "rh.cargos.reativar",
      "auditoria.visualizar_rh",
    ],
  },
  {
    nome: "Auditoria de Licitações",
    descricao: "Perfil inicial do ERP CIFRA.",
    permissoes: ["auditoria.visualizar_licitacoes"],
  },
  {
    nome: "Auditoria de RH",
    descricao: "Perfil inicial do ERP CIFRA.",
    permissoes: ["auditoria.visualizar_rh"],
  },
  {
    nome: "Auditoria Administrativa",
    descricao: "Perfil inicial do ERP CIFRA.",
    permissoes: ["auditoria.visualizar_admin"],
  },
  {
    nome: "Recuperação do Admin",
    descricao: "Perfil inicial do ERP CIFRA.",
    permissoes: ["admin.usuarios.redefinir_senha_admin"],
  },
] as const;

async function seedEstados(): Promise<void> {
  for (const estado of estados) {
    await prisma.estado.upsert({
      where: { uf: estado.uf },
      create: estado,
      update: {
        nome: estado.nome,
        codigoIbge: estado.codigoIbge,
      },
    });
  }
}

async function seedPermissoesEPerfis(): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const permissoesPorCodigo = new Map<string, string>();

    for (const permissao of permissoes) {
      const registro = await tx.permissao.upsert({
        where: { codigo: permissao.codigo },
        create: permissao,
        update: { descricao: permissao.descricao },
        select: { id: true, codigo: true },
      });

      permissoesPorCodigo.set(registro.codigo, registro.id);
    }

    for (const perfilSeed of perfis) {
      const perfil = await tx.perfil.upsert({
        where: { nome: perfilSeed.nome },
        create: {
          nome: perfilSeed.nome,
          descricao: perfilSeed.descricao,
          ativo: true,
        },
        update: {
          descricao: perfilSeed.descricao,
        },
        select: { id: true },
      });

      for (const codigo of perfilSeed.permissoes) {
        const permissaoId = permissoesPorCodigo.get(codigo);

        if (!permissaoId) {
          throw new Error(`Permissão não encontrada no seed: ${codigo}`);
        }

        await tx.perfilPermissao.upsert({
          where: {
            perfilId_permissaoId: {
              perfilId: perfil.id,
              permissaoId,
            },
          },
          create: {
            perfilId: perfil.id,
            permissaoId,
          },
          update: {},
        });
      }
    }
  });
}

async function main(): Promise<void> {
  await seedEstados();
  await seedPermissoesEPerfis();

  console.log("Seed concluído: estados, permissões e perfis.");
  console.log("A conta Admin não é criada por este seed.");
}

main()
  .catch((error: unknown) => {
    console.error("Falha ao executar o seed.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
