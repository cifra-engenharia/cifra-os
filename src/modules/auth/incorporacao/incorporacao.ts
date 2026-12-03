export const INCORPORAR_USUARIO = "admin.usuarios.incorporar";
export const CONTEXTO_ACESSO = "x-cifra-contexto-acesso";
export const CONTEXTO_DESATUALIZADO = "x-cifra-contexto-desatualizado";
export const METODO_REQUISICAO = "x-cifra-metodo-requisicao";

const sensitivePermissions = new Set([
  INCORPORAR_USUARIO,
  "admin.usuarios.criar",
  "admin.usuarios.editar",
  "admin.usuarios.alterar_status",
  "admin.usuarios.gerenciar_perfis",
  "admin.usuarios.redefinir_senha",
  "admin.usuarios.redefinir_senha_admin",
  "admin.perfis.gerenciar",
  "admin.perfis.alterar_status",
  "admin.perfis.gerenciar_permissoes",
  "admin.configuracoes.editar",
  "admin.configuracoes.seguranca",
  "admin.secrets.gerenciar",
  "admin.notificacoes.reenviar",
  "portais.acessos.gerenciar",
]);

export function permissionsDuringIncorporation(permissions: readonly string[]) {
  return permissions.filter((code) => !sensitivePermissions.has(code));
}

export function canIncorporate(
  operatorId: string,
  target: {
    id: string;
    tipoUsuario: string;
    status: string;
    trocaSenhaObrigatoria: boolean;
    bloqueioTecnicoEmail: boolean;
  } | null,
) {
  return Boolean(
    target &&
    target.id !== operatorId &&
    target.tipoUsuario === "REGULAR" &&
    target.status === "ATIVO" &&
    !target.trocaSenhaObrigatoria &&
    !target.bloqueioTecnicoEmail,
  );
}

export function matchesAccessContext(
  expected: string | null,
  presented: string | null,
) {
  return expected === presented;
}
