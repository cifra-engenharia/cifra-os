import type { UsuarioListRecord, UsuarioReferenceData } from "./usuarios.repository";

export type UsuarioPresentation = {
  id: string;
  nome: string | null;
  email: string;
  funcionario: { id: string; nome: string } | null;
  status: "AGUARDANDO_ACESSO" | "ATIVO" | "INATIVO";
  tipo: "REGULAR" | "ADMIN";
  perfis: Array<{ id: string; nome: string; ativo: boolean }>;
  ultimoLogin: null;
};

export function presentUsuario(user: UsuarioListRecord): UsuarioPresentation {
  return {
    id: user.id,
    nome: user.funcionario?.nome ?? null,
    email: user.email,
    funcionario: user.funcionario,
    status: user.status,
    tipo: user.tipoUsuario,
    perfis: user.perfis.map(({ perfil }) => perfil),
    // O banco local ainda não persiste evento de login; a integração de Auth
    // será tratada quando houver contrato de auditoria para esse dado.
    ultimoLogin: null,
  };
}

export function presentUsuarioReferences(references: UsuarioReferenceData) {
  return references;
}
