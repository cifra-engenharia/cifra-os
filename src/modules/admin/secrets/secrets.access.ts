import "server-only";

export type SecretAccessDefinition = {
  chave: string;
  leitores: readonly string[];
  escritores: readonly string[];
};

export const SECRETS_ACCESS: readonly SecretAccessDefinition[] = [
  {
    chave: "notificacoes.smtp.senha",
    leitores: ["notificacoes.entrega"],
    escritores: [],
  },
];
