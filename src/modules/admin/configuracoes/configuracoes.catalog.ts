import { z } from "zod";
import { AUDITORIA_CONFIGURACAO_CHAVES } from "./auditoria-policy";

export const NOTIFICACOES_RH_EMAILS =
  "admin.notificacoes.rh.destinatarios_email";

export function normalizarEmailsNotificacao(value: string): string {
  const emails = value
    .split(/\r?\n|;/)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (
    emails.some(
      (email) =>
        !z.email().safeParse(email).success ||
        email.split("@")[1] !== "cifraengenharia.com.br",
    )
  ) {
    throw new ConfiguracaoCatalogoError(
      "Informe somente e-mails válidos de cifraengenharia.com.br.",
    );
  }
  return [...new Set(emails)].join("\n");
}

export const CONFIGURACAO_TIPOS = [
  "BOOLEAN",
  "INTEGER",
  "DECIMAL",
  "STRING",
  "ENUM",
  "DATE",
] as const;

export type ConfiguracaoTipo = (typeof CONFIGURACAO_TIPOS)[number];
export type ConfiguracaoValor = boolean | number | string;
export type ConfiguracaoAplicacao =
  | "IMEDIATA"
  | "PROXIMA_OPERACAO"
  | "PROXIMA_AUTENTICACAO"
  | "NOVA_SESSAO"
  | "PROXIMA_ALTERACAO_SENHA"
  | "APLICACAO_PENDENTE";

type ConfiguracaoBase = {
  chave: string;
  nome: string;
  descricao: string;
  modulo: string;
  permissao: string;
  aplicacao: ConfiguracaoAplicacao;
  somenteAdmin?: boolean;
  alteracaoCritica?: {
    confirmacao: "SIMPLES";
    criticidadeAuditoria: "ALTA";
  };
};

export type ConfiguracaoInvariant = {
  chaves: readonly string[];
  validate(values: ReadonlyMap<string, ConfiguracaoValor>): void;
};

export type ConfiguracaoDefinition =
  | (ConfiguracaoBase & {
      tipo: "BOOLEAN";
      valorPadrao: boolean;
      validacao?: undefined;
    })
  | (ConfiguracaoBase & {
      tipo: "INTEGER";
      valorPadrao: number;
      validacao?: { minimo?: number; maximo?: number };
    })
  | (ConfiguracaoBase & {
      tipo: "DECIMAL";
      valorPadrao: string;
      validacao?: { minimo?: string; maximo?: string };
    })
  | (ConfiguracaoBase & {
      tipo: "STRING";
      valorPadrao: string;
      validacao?: {
        tamanhoMinimo?: number;
        tamanhoMaximo?: number;
        formato?: "EMAILS_CORPORATIVOS";
      };
    })
  | (ConfiguracaoBase & {
      tipo: "ENUM";
      valorPadrao: string;
      validacao: {
        opcoes: readonly { valor: string; rotulo: string }[];
      };
    })
  | (ConfiguracaoBase & {
      tipo: "DATE";
      valorPadrao: string;
      validacao?: { minimo?: string; maximo?: string };
    });

export class ConfiguracaoCatalogoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfiguracaoCatalogoError";
  }
}

export class ConfiguracaoCatalogo<
  const TDefinitions extends readonly ConfiguracaoDefinition[],
> {
  private readonly byKey: ReadonlyMap<string, ConfiguracaoDefinition>;

  constructor(
    private readonly definitions: TDefinitions,
    private readonly invariants: readonly ConfiguracaoInvariant[] = [],
  ) {
    const entries = new Map<string, ConfiguracaoDefinition>();
    for (const definition of definitions) {
      validateDefinitionMetadata(definition);
      validateDefinitionRules(definition);
      if (entries.has(definition.chave)) {
        throw new ConfiguracaoCatalogoError(
          `Chave de configuração duplicada: ${definition.chave}.`,
        );
      }
      try {
        parseDefinitionValue(definition, definition.valorPadrao);
      } catch {
        throw new ConfiguracaoCatalogoError(
          `Valor padrão inválido para ${definition.chave}.`,
        );
      }
      entries.set(definition.chave, definition);
    }
    for (const invariant of invariants) {
      if (
        invariant.chaves.length < 2 ||
        new Set(invariant.chaves).size !== invariant.chaves.length ||
        invariant.chaves.some((chave) => !entries.has(chave))
      ) {
        throw new ConfiguracaoCatalogoError(
          "Invariante de configuração inválida.",
        );
      }
    }
    this.byKey = entries;
  }

  list(): readonly ConfiguracaoDefinition[] {
    return this.definitions;
  }

  find(chave: string): ConfiguracaoDefinition | null {
    return this.byKey.get(chave) ?? null;
  }

  require(chave: string): ConfiguracaoDefinition {
    const definition = this.find(chave);
    if (!definition) {
      throw new ConfiguracaoCatalogoError(
        `Configuração não definida: ${chave}.`,
      );
    }
    return definition;
  }

  parse(chave: string, value: unknown): ConfiguracaoValor {
    return parseDefinitionValue(this.require(chave), value);
  }

  invariantsFor(chave: string): readonly ConfiguracaoInvariant[] {
    return this.invariants.filter((invariant) =>
      invariant.chaves.includes(chave),
    );
  }
}

function validateDefinitionRules(definition: ConfiguracaoDefinition) {
  if (definition.tipo === "INTEGER") {
    const { minimo, maximo } = definition.validacao ?? {};
    if (
      (minimo !== undefined && !Number.isSafeInteger(minimo)) ||
      (maximo !== undefined && !Number.isSafeInteger(maximo)) ||
      (minimo !== undefined && maximo !== undefined && minimo > maximo)
    ) {
      throw new ConfiguracaoCatalogoError(
        `Limites inválidos para ${definition.chave}.`,
      );
    }
  }
  if (definition.tipo === "DECIMAL") {
    const { minimo, maximo } = definition.validacao ?? {};
    if (
      (minimo !== undefined && !isDecimal(minimo)) ||
      (maximo !== undefined && !isDecimal(maximo)) ||
      (minimo !== undefined &&
        maximo !== undefined &&
        compareDecimal(minimo, maximo) > 0)
    ) {
      throw new ConfiguracaoCatalogoError(
        `Limites inválidos para ${definition.chave}.`,
      );
    }
  }
  if (definition.tipo === "STRING") {
    const { tamanhoMinimo, tamanhoMaximo } = definition.validacao ?? {};
    if (
      (tamanhoMinimo !== undefined &&
        (!Number.isSafeInteger(tamanhoMinimo) || tamanhoMinimo < 0)) ||
      (tamanhoMaximo !== undefined &&
        (!Number.isSafeInteger(tamanhoMaximo) || tamanhoMaximo < 0)) ||
      (tamanhoMinimo !== undefined &&
        tamanhoMaximo !== undefined &&
        tamanhoMinimo > tamanhoMaximo)
    ) {
      throw new ConfiguracaoCatalogoError(
        `Limites inválidos para ${definition.chave}.`,
      );
    }
  }
  if (definition.tipo === "ENUM") {
    const values = definition.validacao.opcoes.map((option) => option.valor);
    if (
      values.length === 0 ||
      new Set(values).size !== values.length ||
      definition.validacao.opcoes.some(
        (option) => !option.valor.trim() || !option.rotulo.trim(),
      )
    ) {
      throw new ConfiguracaoCatalogoError(
        `Opções inválidas para ${definition.chave}.`,
      );
    }
  }
  if (definition.tipo === "DATE") {
    const { minimo, maximo } = definition.validacao ?? {};
    if (
      (minimo !== undefined && !isIsoDate(minimo)) ||
      (maximo !== undefined && !isIsoDate(maximo)) ||
      (minimo !== undefined && maximo !== undefined && minimo > maximo)
    ) {
      throw new ConfiguracaoCatalogoError(
        `Limites inválidos para ${definition.chave}.`,
      );
    }
  }
}

export function createConfiguracaoCatalogo<
  const TDefinitions extends readonly ConfiguracaoDefinition[],
>(
  definitions: TDefinitions,
  invariants: readonly ConfiguracaoInvariant[] = [],
): ConfiguracaoCatalogo<TDefinitions> {
  return new ConfiguracaoCatalogo(definitions, invariants);
}

export const SEGURANCA_CONFIGURACAO_CHAVES = {
  senhaTemporariaValidadeMinutos:
    "admin.seguranca.senha_temporaria.validade_minutos",
  senhaTemporariaTentativasMaximas:
    "admin.seguranca.senha_temporaria.tentativas_maximas",
  sessaoTimeoutInatividadeMinutos:
    "admin.seguranca.sessao.timeout_inatividade_minutos",
  sessaoDuracaoMaximaHoras: "admin.seguranca.sessao.duracao_maxima_horas",
  senhaTamanhoMinimo: "admin.seguranca.senha.tamanho_minimo",
  senhaComplexidade: "admin.seguranca.senha.complexidade",
} as const;

const alteracaoCritica = {
  confirmacao: "SIMPLES",
  criticidadeAuditoria: "ALTA",
} as const;

const segurancaDefinitions = [
  {
    chave: SEGURANCA_CONFIGURACAO_CHAVES.senhaTemporariaValidadeMinutos,
    nome: "Validade da senha temporária",
    descricao: "Tempo de validade de uma nova senha temporária, em minutos.",
    tipo: "INTEGER",
    valorPadrao: 30,
    validacao: { minimo: 5, maximo: 120 },
    modulo: "ADMIN",
    permissao: "admin.configuracoes.seguranca",
    aplicacao: "PROXIMA_OPERACAO",
    alteracaoCritica,
  },
  {
    chave: SEGURANCA_CONFIGURACAO_CHAVES.senhaTemporariaTentativasMaximas,
    nome: "Tentativas da senha temporária",
    descricao:
      "Quantidade máxima de tentativas incorretas, inclusive para senhas temporárias ativas.",
    tipo: "INTEGER",
    valorPadrao: 3,
    validacao: { minimo: 1, maximo: 5 },
    modulo: "ADMIN",
    permissao: "admin.configuracoes.seguranca",
    aplicacao: "IMEDIATA",
    alteracaoCritica,
  },
  {
    chave: SEGURANCA_CONFIGURACAO_CHAVES.sessaoTimeoutInatividadeMinutos,
    nome: "Timeout por inatividade",
    descricao:
      "Tempo sem atividade antes de exigir nova autenticação, em minutos.",
    tipo: "INTEGER",
    valorPadrao: 240,
    validacao: { minimo: 30, maximo: 480 },
    modulo: "ADMIN",
    permissao: "admin.configuracoes.seguranca",
    aplicacao: "NOVA_SESSAO",
    alteracaoCritica,
  },
  {
    chave: SEGURANCA_CONFIGURACAO_CHAVES.sessaoDuracaoMaximaHoras,
    nome: "Duração máxima da sessão",
    descricao:
      "Tempo máximo da sessão, independentemente de atividade, em horas.",
    tipo: "INTEGER",
    valorPadrao: 8,
    validacao: { minimo: 1, maximo: 24 },
    modulo: "ADMIN",
    permissao: "admin.configuracoes.seguranca",
    aplicacao: "NOVA_SESSAO",
    alteracaoCritica,
  },
  {
    chave: SEGURANCA_CONFIGURACAO_CHAVES.senhaTamanhoMinimo,
    nome: "Tamanho mínimo da senha",
    descricao: "Quantidade mínima de caracteres para novas senhas.",
    tipo: "INTEGER",
    valorPadrao: 8,
    validacao: { minimo: 8, maximo: 32 },
    modulo: "ADMIN",
    permissao: "admin.configuracoes.seguranca",
    aplicacao: "PROXIMA_ALTERACAO_SENHA",
    alteracaoCritica,
  },
  {
    chave: SEGURANCA_CONFIGURACAO_CHAVES.senhaComplexidade,
    nome: "Complexidade da senha",
    descricao: "Conjuntos de caracteres exigidos em novas senhas.",
    tipo: "ENUM",
    valorPadrao: "SOMENTE_COMPRIMENTO",
    validacao: {
      opcoes: [
        { valor: "SOMENTE_COMPRIMENTO", rotulo: "Somente comprimento" },
        { valor: "LETRAS_E_NUMEROS", rotulo: "Letras e números" },
        {
          valor: "MAIUSCULAS_MINUSCULAS_E_NUMEROS",
          rotulo: "Maiúsculas, minúsculas e números",
        },
        {
          valor: "MAIUSCULAS_MINUSCULAS_NUMEROS_E_SIMBOLOS",
          rotulo: "Maiúsculas, minúsculas, números e símbolos",
        },
      ],
    },
    modulo: "ADMIN",
    permissao: "admin.configuracoes.seguranca",
    aplicacao: "PROXIMA_ALTERACAO_SENHA",
    alteracaoCritica,
  },
] as const satisfies readonly ConfiguracaoDefinition[];

export const CONFIGURACOES_CATALOGO = createConfiguracaoCatalogo(
  [
    ...segurancaDefinitions,
    {
      chave: AUDITORIA_CONFIGURACAO_CHAVES.meses,
      nome: "Prazo de retenção",
      descricao: "Prazo em meses; zero representa retenção indefinida.",
      tipo: "INTEGER",
      valorPadrao: 0,
      validacao: { minimo: 0, maximo: 120 },
      modulo: "ADMIN",
      permissao: "admin.configuracoes.editar",
      aplicacao: "APLICACAO_PENDENTE",
    },
    {
      chave: AUDITORIA_CONFIGURACAO_CHAVES.alcance,
      nome: "Alcance da política de retenção",
      descricao:
        "Novos registros por padrão; retroatividade exige confirmação.",
      tipo: "ENUM",
      valorPadrao: "NOVOS_REGISTROS",
      validacao: {
        opcoes: [
          { valor: "NOVOS_REGISTROS", rotulo: "Novos registros" },
          { valor: "RETROATIVO", rotulo: "Retroativo" },
        ],
      },
      modulo: "ADMIN",
      permissao: "admin.configuracoes.editar",
      aplicacao: "APLICACAO_PENDENTE",
    },
    {
      chave: NOTIFICACOES_RH_EMAILS,
      nome: "E-mails para alertas de vínculo encerrado",
      descricao:
        "Endereços de cifraengenharia.com.br, separados por linha ou ponto e vírgula. Não exigem conta no ERP. Somente o Admin pode alterar.",
      tipo: "STRING",
      valorPadrao: "",
      validacao: { tamanhoMaximo: 10000, formato: "EMAILS_CORPORATIVOS" },
      modulo: "ADMIN",
      permissao: "admin.configuracoes.seguranca",
      somenteAdmin: true,
      aplicacao: "PROXIMA_OPERACAO",
    },
  ],
  [
    {
      chaves: [
        SEGURANCA_CONFIGURACAO_CHAVES.sessaoTimeoutInatividadeMinutos,
        SEGURANCA_CONFIGURACAO_CHAVES.sessaoDuracaoMaximaHoras,
      ],
      validate(values) {
        const timeout = values.get(
          SEGURANCA_CONFIGURACAO_CHAVES.sessaoTimeoutInatividadeMinutos,
        );
        const duration = values.get(
          SEGURANCA_CONFIGURACAO_CHAVES.sessaoDuracaoMaximaHoras,
        );
        if (
          typeof timeout !== "number" ||
          typeof duration !== "number" ||
          duration * 60 < timeout
        ) {
          throw new ConfiguracaoCatalogoError(
            "A duração máxima da sessão deve ser maior ou igual ao timeout por inatividade.",
          );
        }
      },
    },
  ],
);

function validateDefinitionMetadata(definition: ConfiguracaoDefinition) {
  if (!/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/.test(definition.chave)) {
    throw new ConfiguracaoCatalogoError(
      `Chave de configuração inválida: ${definition.chave}.`,
    );
  }
  for (const [field, value] of [
    ["nome", definition.nome],
    ["descricao", definition.descricao],
    ["modulo", definition.modulo],
    ["permissao", definition.permissao],
  ] as const) {
    if (!value.trim()) {
      throw new ConfiguracaoCatalogoError(
        `${field} é obrigatório para ${definition.chave}.`,
      );
    }
  }
}

function parseDefinitionValue(
  definition: ConfiguracaoDefinition,
  value: unknown,
): ConfiguracaoValor {
  if (definition.tipo === "BOOLEAN") {
    if (typeof value !== "boolean") invalidValue(definition.chave);
    return value;
  }

  if (definition.tipo === "INTEGER") {
    if (!Number.isSafeInteger(value)) invalidValue(definition.chave);
    const number = value as number;
    if (
      (definition.validacao?.minimo !== undefined &&
        number < definition.validacao.minimo) ||
      (definition.validacao?.maximo !== undefined &&
        number > definition.validacao.maximo)
    ) {
      invalidValue(definition.chave);
    }
    return number;
  }

  if (definition.tipo === "DECIMAL") {
    if (typeof value !== "string" || !isDecimal(value)) {
      invalidValue(definition.chave);
    }
    if (
      (definition.validacao?.minimo !== undefined &&
        compareDecimal(value, definition.validacao.minimo) < 0) ||
      (definition.validacao?.maximo !== undefined &&
        compareDecimal(value, definition.validacao.maximo) > 0)
    ) {
      invalidValue(definition.chave);
    }
    return value;
  }

  if (definition.tipo === "STRING") {
    if (typeof value !== "string") invalidValue(definition.chave);
    if (
      (definition.validacao?.tamanhoMinimo !== undefined &&
        value.length < definition.validacao.tamanhoMinimo) ||
      (definition.validacao?.tamanhoMaximo !== undefined &&
        value.length > definition.validacao.tamanhoMaximo)
    ) {
      invalidValue(definition.chave);
    }
    return definition.validacao?.formato === "EMAILS_CORPORATIVOS"
      ? normalizarEmailsNotificacao(value)
      : value;
  }

  if (definition.tipo === "ENUM") {
    if (
      typeof value !== "string" ||
      !definition.validacao.opcoes.some((option) => option.valor === value)
    ) {
      invalidValue(definition.chave);
    }
    return value;
  }

  if (typeof value !== "string" || !isIsoDate(value)) {
    invalidValue(definition.chave);
  }
  if (
    (definition.validacao?.minimo !== undefined &&
      value < definition.validacao.minimo) ||
    (definition.validacao?.maximo !== undefined &&
      value > definition.validacao.maximo)
  ) {
    invalidValue(definition.chave);
  }
  return value;
}

function invalidValue(chave: string): never {
  throw new ConfiguracaoCatalogoError(
    `Valor inválido para a configuração ${chave}.`,
  );
}

function isDecimal(value: string): boolean {
  return /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value);
}

function compareDecimal(left: string, right: string): number {
  if (!isDecimal(left) || !isDecimal(right)) {
    throw new ConfiguracaoCatalogoError("Limite decimal inválido.");
  }
  const leftScale = left.split(".")[1]?.length ?? 0;
  const rightScale = right.split(".")[1]?.length ?? 0;
  const scale = Math.max(leftScale, rightScale);
  const normalize = (value: string, ownScale: number) =>
    BigInt(value.replace(".", "")) * BigInt(10) ** BigInt(scale - ownScale);
  const normalizedLeft = normalize(left, leftScale);
  const normalizedRight = normalize(right, rightScale);
  return normalizedLeft < normalizedRight
    ? -1
    : normalizedLeft > normalizedRight
      ? 1
      : 0;
}

function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}
