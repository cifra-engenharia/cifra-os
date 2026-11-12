import { describe, expect, it } from "vitest";
import {
  AuditoriaRetencaoService,
  type RetencaoHistory,
} from "./retencao.service";
import { AUDITORIA_CONFIGURACAO_CHAVES as keys } from "../configuracoes/auditoria-policy";

function history(decisions: Array<[number, string, string]>): RetencaoHistory {
  let previous: [number, string] = [0, "NOVOS_REGISTROS"];
  const eventos = decisions.flatMap(([meses, alcance, at], index) => {
    const next = [meses, alcance];
    const pair = Object.values(keys).map((chave, key) => ({
      entidadeId: chave,
      requestId: `request-${index}`,
      usuarioId: "actor",
      acao: index ? "ATUALIZACAO" : "CRIACAO",
      versaoEntidade: index + 1,
      createdAt: new Date(at),
      dadosAnteriores: { valor: previous[key] },
      dadosNovos: { valor: next[key] },
    }));
    previous = [meses, alcance];
    return pair;
  });
  return {
    configuracoes: decisions.length
      ? Object.values(keys).map((chave, i) => ({
          id: chave,
          chave,
          versao: decisions.length,
          valor: previous[i],
        }))
      : [],
    eventos,
  };
}
const event = (at: string, modulo = "ADMIN") => ({
  id: "event",
  modulo,
  createdAt: new Date(at),
  conteudo: { original: true },
});
const classify = (
  h: RetencaoHistory,
  at: string,
  now = "2030-01-01T00:00:00Z",
) =>
  new AuditoriaRetencaoService(h).classify(event(at), new Date(now)).retencao;

describe("retenção administrativa", () => {
  it("preserva decisões cujo executor foi removido, mantendo igualdade do par", () => {
    const h = history([[12, "RETROATIVO", "2024-01-01Z"]]);
    h.eventos.forEach((e) => {
      e.usuarioId = null;
    });
    expect(classify(h, "2020-01-01Z")?.meses).toBe(12);
    h.eventos[0].usuarioId = "actor";
    expect(() => new AuditoriaRetencaoService(h)).toThrow(
      "Histórico de retenção inválido.",
    );
  });
  it("mantém indefinido antes da primeira decisão e não classifica outros módulos", () => {
    const h = history([[12, "NOVOS_REGISTROS", "2024-01-01Z"]]);
    expect(classify(h, "2023-01-01Z")).toEqual({
      meses: 0,
      expiraEm: null,
      situacao: "INDEFINIDA",
    });
    const other = event("2020-01-01Z", "RH");
    expect(new AuditoriaRetencaoService(h).classify(other, new Date())).toEqual(
      other,
    );
    expect(classify(history([]), "2024-01-01Z")?.situacao).toBe("INDEFINIDA");
  });
  it.each([1, 7, 12, 24, 60, 120])(
    "calcula %i meses desde o evento",
    (meses) => {
      const h = history([[meses, "RETROATIVO", "2024-01-01Z"]]);
      const expected = new Date("2024-01-15T10:20:30.123Z");
      expected.setUTCMonth(expected.getUTCMonth() + meses);
      expect(classify(h, "2024-01-15T10:20:30.123Z")?.expiraEm).toEqual(
        expected,
      );
    },
  );
  it.each([
    ["2024-01-31T12:00:00Z", 1, "2024-02-29T12:00:00Z"],
    ["2023-01-31T12:00:00Z", 1, "2023-02-28T12:00:00Z"],
    ["2024-02-29T12:00:00Z", 12, "2025-02-28T12:00:00Z"],
  ])("ajusta fim do mês e expira no instante exato: %s", (at, months, end) => {
    const h = history([[months, "RETROATIVO", "2020-01-01Z"]]);
    expect(classify(h, at, end)).toEqual({
      meses: months,
      expiraEm: new Date(end),
      situacao: "EXPIRADA",
    });
    expect(
      classify(h, at, new Date(+new Date(end) - 1).toISOString())?.situacao,
    ).toBe("VIGENTE");
  });
  it("respeita decisões sucessivas, inclusive retroatividade histórica e retorno a indefinido", () => {
    const decisions: Array<[number, string, string]> = [
      [12, "NOVOS_REGISTROS", "2020-01-01Z"],
      [24, "RETROATIVO", "2021-01-01Z"],
      [1, "NOVOS_REGISTROS", "2022-01-01Z"],
    ];
    expect(classify(history(decisions), "2019-01-01Z")?.meses).toBe(24);
    expect(classify(history(decisions), "2022-01-01Z")?.meses).toBe(1);
    decisions.push(
      [0, "RETROATIVO", "2023-01-01Z"],
      [120, "NOVOS_REGISTROS", "2024-01-01Z"],
    );
    expect(classify(history(decisions), "2022-01-01Z")?.situacao).toBe(
      "INDEFINIDA",
    );
    expect(classify(history(decisions), "2024-01-01Z")?.meses).toBe(120);
  });
  it("usa a maior data do par inclusive e a sequência de versões", () => {
    const h = history([[1, "NOVOS_REGISTROS", "2024-01-01Z"]]);
    h.eventos[1].createdAt = new Date("2024-02-01Z");
    h.eventos.reverse();
    expect(classify(h, "2024-01-31Z")?.meses).toBe(0);
    expect(classify(h, "2024-02-01Z")?.meses).toBe(1);
  });
  it.each([
    (h: RetencaoHistory) => {
      h.eventos.pop();
    },
    (h: RetencaoHistory) => {
      h.eventos.push(h.eventos[0]);
    },
    (h: RetencaoHistory) => {
      h.eventos[1].requestId = "other";
    },
    (h: RetencaoHistory) => {
      h.eventos[1].usuarioId = "other";
    },
    (h: RetencaoHistory) => {
      h.eventos[0].versaoEntidade = 2;
    },
    (h: RetencaoHistory) => {
      h.eventos[0].dadosNovos = { valor: 121 };
    },
    (h: RetencaoHistory) => {
      h.eventos[0].dadosAnteriores = { valor: 7 };
    },
    (h: RetencaoHistory) => {
      h.configuracoes[0].valor = 99;
    },
    (h: RetencaoHistory) => {
      h.configuracoes.pop();
    },
    (h: RetencaoHistory) => {
      h.eventos[0].createdAt = new Date(NaN);
    },
  ])("rejeita histórico inconsistente sem expor dados", (corrupt) => {
    const h = history([[12, "RETROATIVO", "2024-01-01Z"]]);
    corrupt(h);
    expect(() => new AuditoriaRetencaoService(h)).toThrow(
      "Histórico de retenção inválido.",
    );
  });
  it("preserva conteúdo e inclui eventos expirados", () => {
    const source = event("2020-01-01Z");
    const before = structuredClone(source);
    const service = new AuditoriaRetencaoService(
      history([[1, "RETROATIVO", "2024-01-01Z"]]),
    );
    const result = service.classify(source, new Date("2030-01-01Z"));
    expect(source).toEqual(before);
    expect(result).toMatchObject(before);
    expect(result.retencao?.situacao).toBe("EXPIRADA");
  });
  it("aceita todos os personalizados de 1 a 120 meses", () => {
    for (let meses = 1; meses <= 120; meses++) {
      expect(
        classify(history([[meses, "RETROATIVO", "2024-01-01Z"]]), "2024-01-01Z")
          ?.meses,
      ).toBe(meses);
    }
  });
  it("rejeita quebra da cadeia e versão ausente no meio do histórico", () => {
    const h = history([
      [12, "NOVOS_REGISTROS", "2020-01-01Z"],
      [1, "RETROATIVO", "2021-01-01Z"],
      [24, "NOVOS_REGISTROS", "2022-01-01Z"],
    ]);
    h.eventos[2].dadosAnteriores = { valor: 7 };
    expect(() => new AuditoriaRetencaoService(h)).toThrow(
      "Histórico de retenção inválido.",
    );
    h.eventos[2].dadosAnteriores = { valor: 12 };
    h.eventos[2].versaoEntidade = 3;
    expect(() => new AuditoriaRetencaoService(h)).toThrow(
      "Histórico de retenção inválido.",
    );
  });
  it("processa versões mesmo com relógios fora de ordem e correlação reutilizada", () => {
    const h = history([
      [12, "RETROATIVO", "2024-01-01Z"],
      [1, "RETROATIVO", "2023-01-01Z"],
    ]);
    h.eventos.forEach((e) => {
      e.requestId = "same-request";
    });
    expect(classify(h, "2020-01-01Z")?.meses).toBe(1);
  });
});
