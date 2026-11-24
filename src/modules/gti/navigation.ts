import { gerenciarAcessos } from "./portal-acessos.service";

export const GTI_PERMISSIONS = [
  "portais.administracao.visualizar",
  "portais.administracao.gerenciar",
  "admin.perfis.visualizar",
  "admin.usuarios.gerenciar_perfis",
  gerenciarAcessos,
] as const;
