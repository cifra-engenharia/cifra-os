import type { PrismaClient } from "../src/generated/prisma/client";

export const estados = [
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

const catalogoPortais = [
  {
    codigo: "portais.administracao.visualizar",
    descricao: "Consultar portais e histórico.",
  },
  {
    codigo: "portais.administracao.gerenciar",
    descricao: "Editar conteúdo dos portais.",
  },
  {
    codigo: "portais.administracao.alterar_status",
    descricao: "Alterar situação dos portais.",
  },
  {
    codigo: "portais.acessos.gerenciar",
    descricao: "Gerenciar acessos aos portais.",
  },
] as const;

const catalogoEnderecos = [
  {
    codigo: "enderecos.administracao.visualizar",
    descricao: "Consultar endereços e histórico no GTI.",
  },
  {
    codigo: "enderecos.administracao.gerenciar",
    descricao: "Cadastrar e editar endereços e vínculos.",
  },
  {
    codigo: "enderecos.administracao.alterar_status",
    descricao: "Ativar e inativar endereços.",
  },
] as const;
export const permissoes = [
  ...catalogoEnderecos,
  ...catalogoPortais,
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
  { codigo: "rh.setores.visualizar", descricao: "Visualizar setores" },
  { codigo: "rh.setores.criar", descricao: "Criar setores" },
  { codigo: "rh.setores.editar", descricao: "Editar setores" },
  { codigo: "calendario.eventos.criar", descricao: "Criar eventos" },
  { codigo: "calendario.eventos.editar_proprios", descricao: "Editar eventos próprios" },
  { codigo: "calendario.eventos.editar_terceiros", descricao: "Editar eventos de terceiros" },
  { codigo: "calendario.eventos.cancelar_proprios", descricao: "Cancelar eventos próprios" },
  { codigo: "calendario.eventos.cancelar_terceiros", descricao: "Cancelar eventos de terceiros" },
  { codigo: "rh.cargos.criar", descricao: "Criar cargos." },
  { codigo: "rh.cargos.editar", descricao: "Editar cargos." },
  { codigo: "rh.cargos.inativar", descricao: "Inativar cargos." },
  { codigo: "rh.cargos.reativar", descricao: "Reativar cargos." },
  {
    codigo: "auditoria.visualizar_rh",
    descricao: "Visualizar e exportar auditoria de RH.",
  },
  {
    codigo: "admin.dashboard.visualizar",
    descricao: "Visualizar o dashboard administrativo.",
  },
  {
    codigo: "admin.usuarios.visualizar",
    descricao: "Visualizar usuários do ERP.",
  },
  {
    codigo: "admin.usuarios.incorporar",
    descricao: "Incorporar usuários na listagem de usuários.",
  },
  { codigo: "admin.usuarios.criar", descricao: "Criar usuários." },
  { codigo: "admin.usuarios.editar", descricao: "Editar usuários." },
  {
    codigo: "admin.usuarios.alterar_status",
    descricao: "Alterar o status de usuários.",
  },
  {
    codigo: "admin.usuarios.gerenciar_perfis",
    descricao: "Gerenciar os perfis atribuídos aos usuários.",
  },
  {
    codigo: "admin.usuarios.redefinir_senha",
    descricao: "Redefinir senhas de usuários regulares.",
  },
  {
    codigo: "admin.usuarios.redefinir_senha_admin",
    descricao: "Redefinir a senha da única conta Admin.",
  },
  { codigo: "admin.perfis.visualizar", descricao: "Visualizar perfis." },
  { codigo: "admin.perfis.gerenciar", descricao: "Gerenciar perfis." },
  {
    codigo: "admin.perfis.alterar_status",
    descricao: "Alterar o status de perfis.",
  },
  {
    codigo: "admin.perfis.gerenciar_permissoes",
    descricao: "Gerenciar permissões dos perfis.",
  },
  {
    codigo: "admin.auditoria.gerenciar",
    descricao: "Gerenciar a auditoria administrativa.",
  },
  {
    codigo: "admin.pendencias.visualizar",
    descricao: "Visualizar pendências administrativas.",
  },
  {
    codigo: "admin.pendencias.resolver",
    descricao: "Resolver pendências administrativas.",
  },
  {
    codigo: "admin.configuracoes.visualizar",
    descricao: "Visualizar configurações administrativas.",
  },
  {
    codigo: "admin.configuracoes.editar",
    descricao: "Editar configurações administrativas.",
  },
  {
    codigo: "admin.configuracoes.seguranca",
    descricao: "Gerenciar configurações de segurança.",
  },
  {
    codigo: "admin.secrets.gerenciar",
    descricao: "Gerenciar segredos administrativos.",
  },
  {
    codigo: "admin.notificacoes.reenviar",
    descricao: "Consultar entregas e autorizar reenvios de notificações.",
  },
] as const;

const perfisPortais = [
  {
    id: "78776141-36cb-4143-ad4e-342976604531",
    nome: "Consulta de Portais",
    permissoes: ["portais.administracao.visualizar"],
  },
  {
    id: "a51daec2-7755-4d45-be47-dbc33f46601c",
    nome: "Editor de Portais",
    permissoes: [
      "portais.administracao.visualizar",
      "portais.administracao.gerenciar",
    ],
  },
  {
    id: "c7ddbefc-3fd0-45a8-8144-32c5b381b93d",
    nome: "Gestor de Portais",
    permissoes: [
      "portais.administracao.visualizar",
      "portais.administracao.gerenciar",
      "portais.administracao.alterar_status",
      "portais.acessos.gerenciar",
    ],
  },
].map(({ id, nome, permissoes }) => ({
  id,
  nome,
  descricao: nome,
  permissoes,
}));

const perfisEnderecos = [
  {
    id: "9ab6bb7b-fc52-476c-b381-70073eb5c2ed",
    nome: "Consulta de Endereços",
    nivel: 1,
  },
  {
    id: "390d1767-6712-421f-982a-33cfa907a083",
    nome: "Editor de Endereços",
    nivel: 2,
  },
  {
    id: "0df9fc16-7487-4b5b-8d23-453f8465d299",
    nome: "Gestor de Endereços",
    nivel: 3,
  },
].map(({ id, nome, nivel }) => ({
  id,
  nome,
  descricao: nome,
  permissoes: catalogoEnderecos.slice(0, nivel).map((p) => p.codigo),
}));
export const perfis = [
  ...perfisEnderecos,
  ...perfisPortais,
  {
    nome: "Consulta Licitações",
    descricao: "Perfil inicial do CIFRA OS.",
    permissoes: [
      "licitacoes.clientes.visualizar",
      "licitacoes.contratos.visualizar",
      "licitacoes.contratos.visualizar_valores",
    ],
  },
  {
    nome: "Operador Licitações",
    descricao: "Perfil inicial do CIFRA OS.",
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
    descricao: "Perfil inicial do CIFRA OS.",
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
      "auditoria.visualizar_licitacoes",
    ],
  },
  {
    nome: "Consulta RH",
    descricao: "Perfil inicial do CIFRA OS.",
    permissoes: ["rh.funcionarios.visualizar", "rh.cargos.visualizar"],
  },
  {
    nome: "Operador RH",
    descricao: "Perfil inicial do CIFRA OS.",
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
    descricao: "Perfil inicial do CIFRA OS.",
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
    descricao: "Perfil inicial do CIFRA OS.",
    permissoes: ["auditoria.visualizar_licitacoes"],
  },
  {
    nome: "Auditoria de RH",
    descricao: "Perfil inicial do CIFRA OS.",
    permissoes: ["auditoria.visualizar_rh"],
  },
  {
    nome: "Auditoria Administrativa",
    descricao: "Perfil inicial do CIFRA OS.",
    permissoes: ["admin.auditoria.gerenciar"],
  },
  {
    nome: "Recuperação do Admin",
    descricao: "Perfil inicial do CIFRA OS.",
    permissoes: ["admin.usuarios.redefinir_senha_admin"],
  },
] as const;

async function seedEstados(prisma: PrismaClient): Promise<void> {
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

async function seedPermissoesEPerfis(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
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
        if ("id" in perfilSeed) {
          if (await tx.perfil.findUnique({ where: { id: perfilSeed.id } }))
            continue;
          const homonimos = await tx.$queryRaw<Array<{ id: string }>>`
            SELECT id FROM perfis WHERE lower(btrim(nome)) = lower(btrim(${perfilSeed.nome}))
          `;
          if (homonimos.length) {
            const mensagem = `Perfil homônimo de origem desconhecida: ${perfilSeed.nome}`;
            console.error(mensagem);
            throw new Error(mensagem);
          }
          await tx.perfil.create({
            data: {
              id: perfilSeed.id,
              nome: perfilSeed.nome,
              descricao: perfilSeed.descricao,
              permissoes: {
                create: perfilSeed.permissoes.map((codigo) => ({
                  permissao: { connect: { codigo } },
                })),
              },
            },
          });
          continue;
        }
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

        if (perfisEnderecos.some(({ id }) => id === perfil.id)) {
          throw new Error(
            `Nome de perfil legado ocupado por perfil de Endereços: ${perfilSeed.nome}`,
          );
        }
        if (perfisPortais.some(({ id }) => id === perfil.id)) {
          const mensagem = `Nome de perfil legado ocupado por perfil de Portais: ${perfilSeed.nome}`;
          console.error(mensagem);
          throw new Error(mensagem);
        }

        for (const codigo of perfilSeed.permissoes) {
          const permissaoId = permissoesPorCodigo.get(codigo);

          if (!permissaoId) {
            throw new Error(`Permissão não encontrada no seed: ${codigo}`);
          }

          try {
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
          } catch (error) {
            console.error(
              `Falha ao vincular perfil "${perfilSeed.nome}" à permissão "${codigo}".`,
            );
            throw error;
          }
        }
      }
    },
    { timeout: 30_000 },
  );
}

export async function runSeed(prisma: PrismaClient): Promise<void> {
  await seedEstados(prisma);
  await seedPermissoesEPerfis(prisma);
}
