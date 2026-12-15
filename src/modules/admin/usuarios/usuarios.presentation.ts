import type {
  UsuarioDetailResult,
  UsuarioListRecord,
  UsuarioReferenceData,
} from "./usuarios.repository";

export type UsuarioPresentation = {
  id: string;
  nome: string | null;
  fotoId?: string | null;
  email: string;
  telefoneFuncional?: string | null;
  funcionario: { id: string; nome: string } | null;
  status: "AGUARDANDO_ACESSO" | "ATIVO" | "INATIVO";
  tipo: "REGULAR" | "ADMIN";
  perfis: Array<{ id: string; nome: string; ativo: boolean }>;
  ultimoLogin: string | null;
  podeIncorporar?: boolean;
};

export function presentUsuario(user: UsuarioListRecord): UsuarioPresentation {
  return {
    id: user.id,
    nome: user.nome ?? user.funcionario?.nome ?? null,
    fotoId: user.exibirFoto ? user.id : null,
    email: user.email,
    telefoneFuncional: user.telefoneFuncional ?? null,
    funcionario: user.funcionario,
    status: user.status,
    tipo: user.tipoUsuario,
    perfis: user.perfis.map(({ perfil }) => perfil),
    ultimoLogin: user.ultimoLogin?.toISOString() ?? null,
  };
}

export function presentUsuarioReferences(references: UsuarioReferenceData) {
  return references;
}

export function presentUsuarioDetail({
  usuario,
  historico,
  todasPermissoes,
}: UsuarioDetailResult) {
  const perfis = usuario.perfis.map(({ perfil }) => ({
    id: perfil.id,
    nome: perfil.nome,
    ativo: perfil.ativo,
    permissoes: perfil.permissoes
      .map(({ permissao }) => permissao.codigo)
      .sort(),
  }));
  const permissoesEfetivas =
    usuario.tipoUsuario === "ADMIN"
      ? todasPermissoes
      : [
          ...new Set(
            perfis
              .filter((perfil) => perfil.ativo)
              .flatMap((perfil) => perfil.permissoes),
          ),
        ].sort();
  const senha = usuario.redefinicoesRecebidas[0] ?? null;
  return {
    id: usuario.id,
    nome: usuario.nome ?? usuario.funcionario?.nome ?? null,
    fotoId: usuario.exibirFoto ? usuario.id : null,
    email: usuario.email,
    telefoneFuncional: usuario.telefoneFuncional ?? null,
    versao: usuario.versao,
    tipo: usuario.tipoUsuario,
    status: usuario.status,
    funcionario: usuario.funcionario,
    perfis,
    permissoesEfetivas,
    ultimoLogin: usuario.ultimoLogin?.toISOString() ?? null,
    senhaTemporaria: senha
      ? {
          status: senha.status,
          expiraEm: senha.expiraEm.toISOString(),
          usadaEm: senha.usadaEm?.toISOString() ?? null,
          invalidadaEm: senha.invalidadaEm?.toISOString() ?? null,
          tentativasFalhas: senha.tentativasFalhas,
        }
      : null,
    historico: historico.map(({ usuario: executor, usuarioIncorporadoEmail, ...item }) => ({
      ...item,
      ...(usuarioIncorporadoEmail ? {
        incorporado: usuarioIncorporadoEmail,
        executor: executor?.funcionario?.nome ?? executor?.email ?? "Sem executor identificado",
      } : {}),
      createdAt: item.createdAt.toISOString(),
      ...(item.retencao
        ? {
            retencao: {
              ...item.retencao,
              expiraEm: item.retencao.expiraEm?.toISOString() ?? null,
            },
          }
        : {}),
    })),
  };
}
