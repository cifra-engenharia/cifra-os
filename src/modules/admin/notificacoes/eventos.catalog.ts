export type CanalNotificacao = "ERP" | "EMAIL";
export function canaisHabilitados(
  politica: { obrigatorio: boolean; canais: readonly CanalNotificacao[] },
  preferencia: Partial<Record<CanalNotificacao, boolean>> = {},
) {
  return politica.canais.filter(
    (canal) => politica.obrigatorio || preferencia[canal] !== false,
  );
}

const obrigatoria = {
  versao: 1,
  obrigatorio: true,
  canais: ["ERP", "EMAIL"],
  criticidade: "ALTA",
  pendenciaEmFalha: true,
} as const;

export const EVENTOS_NOTIFICACAO = {
  CADASTRO_CONFIRMADO: {
    ...obrigatoria,
    titulo: "Novo usuário cadastrado",
    conteudo: (nome: string, email: string) =>
      `Um novo usuário confirmou seu cadastro no CIFRA OS. Nome: ${nome}\nE-mail: ${email}\n\nAvalie e libere os perfis e as permissões necessários em GTI → Usuários.`,
  },
  ADMIN_RECUPERADO: {
    ...obrigatoria,
    titulo: "Recuperação do acesso do Admin realizada",
    conteudo:
      "A recuperação do seu acesso de Admin foi realizada. Caso não reconheça esta operação, solicite avaliação administrativa.",
  },
  VINCULO_ENCERRADO_USUARIO_ATIVO: {
    ...obrigatoria,
    titulo: "Vínculo encerrado com usuário ativo",
    conteudo:
      "Um vínculo empregatício foi encerrado e o usuário permanece ativo. Avalie o acesso na pendência administrativa; a conta não foi inativada automaticamente.",
  },
} as const;
export type TipoEventoNotificacao = keyof typeof EVENTOS_NOTIFICACAO;
