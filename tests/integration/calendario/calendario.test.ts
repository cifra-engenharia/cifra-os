import { hoje, paraGoogle, eventoSchema } from "@/modules/calendario/service";
import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import {
  createFuncionarioPessoaData,
  createVinculoFuncionarioData,
} from "../funcionario-fixtures";
import {
  consultar,
  proximos,
  opcoesPublico,
  publicar,
  salvarSetor,
} from "@/modules/calendario/repository";
import { preferencia, vincular } from "@/modules/calendario/google";
vi.mock("@/core/database/prisma", async () => ({
  prisma: (await import("@/core/database/prisma-test")).prismaTest,
}));
const cookies = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (k: string, v: string) => cookies.set(k, v),
    get: (k: string) => ({ value: cookies.get(k) }),
    delete: () => cookies.clear(),
  }),
}));
it.each(["envio", "inicio", "intervalo", "desconexao", "publico", "legado"])(
  "calendário com Google simulado · %s",
  async (cenario) => {
    const autor = randomUUID(),
      alvo = randomUUID(),
      perfil = randomUUID(),
      outro = randomUUID();
    const ids = [autor, alvo, outro],
      funcs: string[] = [];
    let setor = "",
      evento = "";
    const grants = [
      "calendario.eventos.criar",
      "calendario.eventos.editar_proprios",
      "calendario.eventos.cancelar_proprios",
      "rh.setores.visualizar",
      "rh.setores.criar",
    ];
    try {
      for (const id of ids) {
        const f = await db.funcionario.create({
          data: {
            ...createFuncionarioPessoaData(),
            cpf: String(Math.floor(10000000000 + Math.random() * 89999999999)),
            vinculos: { create: createVinculoFuncionarioData() },
          },
        });
        funcs.push(f.id);
        await db.usuario.create({
          data: {
            id,
            email: id + "@cifraengenharia.com.br",
            authUserId: randomUUID(),
            funcionarioId: f.id,
            tipoUsuario: "REGULAR",
            status: "ATIVO",
            ufLotacao: "PE",
          },
        });
      }
      await db.perfil.create({
        data: {
          id: perfil,
          nome: "Calendário " + perfil,
          usuarios: { create: { usuarioId: autor } },
          permissoes: {
            create: grants.map((codigo) => ({
              permissao: { connect: { codigo } },
            })),
          },
        },
      });
      setor = (await salvarSetor(autor, { nome: perfil, ativo: true })).id;
      await db.vinculoFuncionario.updateMany({
        where: { funcionarioId: funcs[1] },
        data: { setorId: setor },
      });
      const data = {
        acao: "criar",
        titulo: "Sigilo",
        descricao: "segredo",
        categoria: "Reunião",
        local: "sala",
        link: "",
        inicio: "2098-04-03T10:00",
        fim: "2098-04-03T12:00",
        diaInteiro: false,
        todos: false,
        ufs: [],
        pessoas: [alvo],
        setores: [setor],
        detalhes: false,
        avisar: true,
      };
      if (cenario === "publico") {
        const mensal = await consultar(autor, grants, false, "2098-04");
        expect(mensal).not.toHaveProperty("usuarios");
        await expect(opcoesPublico(outro, [], null)).rejects.toMatchObject({
          status: 403,
        });
        const opcoes = await opcoesPublico(autor, grants, null);
        expect(opcoes.usuarios.filter((p) => p.id === alvo)).toHaveLength(1);
        return;
      }
      if (cenario === "intervalo") {
        for (const [de, ate, fim] of [
          ["2098-03-31", "2098-04-01", "2098-04-02"],
          ["2098-12-31", "2099-01-01", "2099-01-02"],
        ]) {
          for (const [hora, diaInteiro] of [
            ["00:00", false],
            ["00:01", false],
            ["00:00", true],
          ] as const) {
            const entrada = {
              ...data,
              inicio: de + (diaInteiro ? "T00:00" : "T22:00"),
              fim: ate + "T" + hora,
              diaInteiro,
              avisar: false,
            };
            const { id } = await publicar(autor, entrada);
            const aparece = async (d: string) =>
              (await consultar(alvo, [], false, d.slice(0, 7))).eventos.some(
                (e) => e.id === id,
              );
            expect(await aparece(de)).toBe(true);
            expect(await aparece(ate)).toBe(diaInteiro || hora === "00:01");
            if (diaInteiro)
              expect(paraGoogle(entrada, "").end).toEqual({ date: fim });
          }
        }
        return;
      }
      if (cenario === "inicio") {
        const proxima = () => proximos(alvo);
        const inserir = async (
          titulo: string,
          inicio: string,
          fim: string,
          pessoas = [alvo],
          cancelado = false,
        ) => {
          const { avisar, ...registro } = eventoSchema.parse(data);
          expect(avisar).toBe(true);
          return db.eventoCalendario.create({
            data: {
              ...registro,
              autorId: autor,
              titulo,
              inicio,
              fim,
              pessoas,
              setores: [],
              cancelado,
            },
          });
        };
        await inserir("encerrado", "2000-01-01T08:00", hoje() + "T00:00");
        await inserir("cancelado", data.inicio, data.fim, [alvo], true);
        await inserir("restrito", data.inicio, data.fim, [outro]);
        expect(await proxima()).toEqual({ eventos: [], restantes: 0 });
        const eventos = [];
        for (const ano of [2001, 2097, 2096, 2095, 2094, 2093]) {
          const { id, titulo, categoria, inicio, diaInteiro } = await inserir(
            String(ano),
            ano + "-04-01T10:00",
            data.fim,
          );
          eventos.push({ id, titulo, categoria, inicio, diaInteiro });
          expect(await proxima()).toEqual({
            eventos: [...eventos]
              .sort((a, b) => a.inicio.localeCompare(b.inicio))
              .slice(0, 2),
            restantes: Math.max(0, eventos.length - 2),
          });
        }
        return;
      }
      await expect(publicar(outro, data)).rejects.toThrow();
      evento = (await publicar(autor, data)).id;
      const ver = (id: string) => consultar(id, [], false, "2098-04");
      expect((await ver(outro)).eventos.some((e) => e.id === evento)).toBe(
        false,
      );
      expect(
        (await ver(alvo)).eventos.find((e) => e.id === evento)?.pessoas,
      ).toEqual([]);
      expect(
        await db.notificacao.count({ where: { destinatarioId: alvo } }),
      ).toBe(1);
      await expect(
        publicar(outro, { ...data, acao: "cancelar", id: evento, versao: 1 }),
      ).rejects.toThrow();
      const scope = "https://www.googleapis.com/auth/calendar.app.created";
      for (const [key, value] of Object.entries({
        CLIENT_ID: "test",
        CLIENT_SECRET: "test",
        KEY: Buffer.alloc(32, 2).toString("base64"),
        ORIGIN: "http://localhost",
      }))
        vi.stubEnv("CALENDARIO_" + key, value);
      const requests: { method: string; body: string }[] = [];
      let remoto = "";
      let estado = "confirmed";
      let conflito = false;
      vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
        if (url.includes("oauth2.googleapis.com"))
          return Response.json({
            access_token: "test",
            refresh_token: "test",
            scope,
          });
        if (url.includes("userinfo"))
          return Response.json({ email: "teste@example.com" });
        if (url.endsWith("/calendars")) return Response.json({ id: "teste" });
        if (init.method === "GET") {
          if (!url.includes("/events/" + remoto))
            throw Error("Cópia incorreta");
          if (estado === "falha") return new Response(null, { status: 503 });
          if (estado === "ausente") return new Response(null, { status: 404 });
          return Response.json({ id: remoto, status: estado, etag: '"v1"' });
        }
        if (init.method === "POST") remoto = JSON.parse(String(init.body)).id;
        requests.push({ method: init.method!, body: String(init.body) });
        if (init.method === "POST" && conflito)
          return new Response(null, { status: 409 });
        return Response.json({});
      });
      const auth = await preferencia(alvo, { acao: "conectar" });
      const params = new URL((auth as { url: string }).url).searchParams;
      params.set("code", "teste");
      await vincular(alvo, params);
      const salvar = (versao = 2) =>
        preferencia(alvo, {
          acao: "selecionar",
          id: evento,
          versao,
          valor: true,
        });
      const verificar = () =>
        preferencia(alvo, { acao: "verificar", id: evento });
      await db.agendaUsuario.update({
        where: { usuarioId: alvo },
        data: { automatico: true },
      });
      await expect(
        preferencia(alvo, { acao: "automatico", valor: true }),
      ).rejects.toThrow();
      await expect(
        preferencia(alvo, { acao: "sincronizar" }),
      ).rejects.toThrow();
      await expect(
        preferencia(outro, {
          acao: "selecionar",
          id: evento,
          versao: 1,
          valor: true,
        }),
      ).rejects.toThrow();
      expect(requests).toHaveLength(0);
      if (cenario === "legado") {
        await publicar(autor, {
          ...data,
          acao: "editar",
          id: evento,
          versao: 1,
          detalhes: true,
          descricao: "versão nova",
        });
        await expect(salvar(1)).rejects.toMatchObject({ status: 409 });
        expect(requests).toHaveLength(0);
        expect(await db.copiaAgenda.count({ where: { usuarioId: alvo } })).toBe(
          0,
        );
        await salvar(2);
        expect(requests).toHaveLength(1);
        expect(requests[0].body).toContain("versão nova");
        expect(
          await db.agendaUsuario.findUnique({ where: { usuarioId: alvo } }),
        ).toMatchObject({ automatico: true });
        return;
      }
      if (cenario === "desconexao") {
        const antigos = [randomUUID(), randomUUID(), randomUUID()];
        const finais = ["2098-03-01", "2098-04-01", "2001-01-01"];
        for (const [i, externo] of antigos.entries()) {
          const { id } = await publicar(autor, { ...data, avisar: false });
          await db.copiaAgenda.create({
            data: { usuarioId: alvo, eventoId: id, externo, versao: 1 },
          });
          if (i === 0)
            await publicar(autor, {
              ...data,
              id,
              acao: "editar",
              versao: 1,
              inicio: "2000-01-01T10:00",
              fim: "2000-01-01T11:00",
            });
        }
        await db.agendaUsuario.create({
          data: { usuarioId: outro, copias: { create: { eventoId: evento } } },
        });
        const removidas: number[] = [];
        let falhar = true;
        vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
          if (url.includes("oauth2.googleapis.com"))
            return Response.json({ access_token: "teste" });
          const i = antigos.findIndex((id) =>
            url.includes(id.replaceAll("-", "")),
          );
          if (i < 0) throw Error("conta incorreta");
          if (init.method === "GET")
            return Response.json({
              status: "confirmed",
              etag: "v1",
              end:
                i === 1
                  ? { date: finais[i] }
                  : { dateTime: finais[i] + "T12:00:00-03:00" },
            });
          if (falhar && removidas.length === 1)
            return new Response(null, { status: 503 });
          removidas.push(i);
          return Response.json({});
        });
        const sair = () =>
          preferencia(alvo, { acao: "desconectar", remover: true });
        await expect(sair()).rejects.toThrow(/incompleta/);
        expect(await db.copiaAgenda.count({ where: { usuarioId: alvo } })).toBe(
          2,
        );
        falhar = false;
        await sair();
        expect(removidas.sort()).toEqual([0, 1]);
        expect(
          await db.copiaAgenda.count({ where: { usuarioId: outro } }),
        ).toBe(1);
        return;
      }
      await salvar(1);
      expect(requests[0].body).not.toMatch(/Sigilo|segredo/);
      await salvar(1);
      expect(requests).toHaveLength(1);
      expect(await verificar()).toMatchObject({ salvo: true });
      estado = "falha";
      await expect(verificar()).rejects.toThrow();
      estado = "cancelled";
      expect(await verificar()).toMatchObject({ salvo: false });
      expect(requests).toHaveLength(1);
      const anterior = remoto;
      await salvar(1);
      expect(remoto).not.toBe(anterior);
      estado = "confirmed";
      const edit = {
        ...data,
        id: evento,
        versao: 1,
        acao: "editar",
        detalhes: true,
        local: "novo",
        descricao: "versão nova",
      };
      await publicar(autor, edit);
      await expect(publicar(autor, edit)).rejects.toThrow();
      await expect(
        publicar(autor, { acao: "cancelar", id: evento, versao: 1 }),
      ).rejects.toMatchObject({ status: 409 });
      await expect(salvar(1)).rejects.toMatchObject({ status: 409 });
      expect(
        await db.copiaAgenda.findFirst({
          where: { usuarioId: alvo, eventoId: evento },
        }),
      ).toMatchObject({ versao: 1 });
      expect(requests.map((r) => r.method)).toEqual(["POST", "POST"]);
      expect(
        (
          await db.agendaUsuario.findUniqueOrThrow({
            where: { usuarioId: alvo },
          })
        ).pendente,
      ).toBe(false);
      await salvar();
      expect(requests.at(-1)?.body).toContain("versão nova");
      expect(requests.at(-1)?.body).toContain("Sigilo");
      await preferencia(alvo, {
        acao: "selecionar",
        id: evento,
        versao: 2,
        valor: false,
      });
      expect(requests.map((r) => r.method)).toEqual([
        "POST",
        "POST",
        "PUT",
        "DELETE",
      ]);
      estado = "ausente";
      conflito = true;
      await expect(salvar()).rejects.toThrow();
      conflito = false;
      await salvar();
      await publicar(autor, { acao: "cancelar", id: evento, versao: 2 });
      await expect(salvar()).rejects.toThrow();
      expect(requests.at(-1)?.method).toBe("POST");
      expect(
        await db.notificacao.count({ where: { destinatarioId: alvo } }),
      ).toBe(3);
      expect(await db.auditoria.count({ where: { entidadeId: evento } })).toBe(
        3,
      );
      const apenasSetor = await publicar(autor, {
        ...data,
        pessoas: [],
        avisar: false,
      });
      expect(requests.filter((r) => r.method === "POST")).toHaveLength(4);
      expect(
        await db.notificacao.count({ where: { destinatarioId: alvo } }),
      ).toBe(3);
      await db.vinculoFuncionario.updateMany({
        where: { funcionarioId: funcs[1] },
        data: { setorId: null },
      });
      expect(
        (await ver(alvo)).eventos.some((e) => e.id === apenasSetor.id),
      ).toBe(false);
      await expect(
        preferencia(alvo, {
          acao: "selecionar",
          id: apenasSetor.id,
          versao: 1,
          valor: true,
        }),
      ).rejects.toThrow();
      const antes = requests.length;
      await preferencia(alvo, { acao: "desconectar", remover: false });
      expect(requests).toHaveLength(antes);
      expect(requests.at(-1)?.method).toBe("POST");
      expect(
        (
          await db.agendaUsuario.findUniqueOrThrow({
            where: { usuarioId: alvo },
          })
        ).credencial,
      ).toBeNull();
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
      await db.auditoria.deleteMany({ where: { usuarioId: { in: ids } } });
      await db.notificacao.deleteMany({
        where: { destinatarioId: { in: ids } },
      });
      await db.agendaUsuario.deleteMany({ where: { usuarioId: { in: ids } } });
      await db.eventoCalendario.deleteMany({ where: { autorId: autor } });
      await db.perfil.deleteMany({ where: { id: perfil } });
      await db.usuario.deleteMany({ where: { id: { in: ids } } });
      await db.vinculoFuncionario.deleteMany({
        where: { funcionarioId: { in: funcs } },
      });
      await db.funcionario.deleteMany({ where: { id: { in: funcs } } });
      if (setor) await db.setor.deleteMany({ where: { id: setor } });
    }
  },
);
