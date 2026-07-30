export type AuthUserCadastroPublico = {
  id: string;
  userMetadata: Record<string, unknown>;
  appMetadata: Record<string, unknown>;
};

export type CadastrarUsuarioAuthInput = {
  email: string;
  senha: string;
  signupNonce: string;
  emailRedirectTo: string;
};

export type CadastrarUsuarioAuthOutput = {
  usuario: AuthUserCadastroPublico | null;
  sessaoCriada: boolean;
};

export type ReenviarConfirmacaoAuthInput = {
  email: string;
  emailRedirectTo: string;
};

export type AtualizarMetadataAuthInput = {
  userMetadata: Record<string, unknown>;
  appMetadata: Record<string, unknown>;
};

export interface CadastroPublicoAuthGateway {
  cadastrarUsuario(
    input: CadastrarUsuarioAuthInput,
  ): Promise<CadastrarUsuarioAuthOutput>;
  reenviarConfirmacao(input: ReenviarConfirmacaoAuthInput): Promise<void>;
  consultarUsuarioPorId(
    authUserId: string,
  ): Promise<AuthUserCadastroPublico | null>;
  atualizarMetadata(
    authUserId: string,
    input: AtualizarMetadataAuthInput,
  ): Promise<void>;
  excluirUsuario(authUserId: string): Promise<void>;
}
