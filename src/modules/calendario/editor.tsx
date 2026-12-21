"use client";
import { useState, type ReactNode } from "react";
import { IconX } from "@tabler/icons-react";
import { estadosLotacao, ufsLotacao } from "@/core/lotacao/estados";
import { Combobox } from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, Escolha, Caixa, Rodape, field, row } from "./ui";
import {
  categorias,
  eventoSchema,
  publico,
  type Dados,
  type Evento,
  type Formulario,
} from "./service";
function Multi({
  items,
  nome,
  ids,
  onChange,
}: {
  items: { id: string; nome: string }[];
  nome: string;
  ids: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <div className={field}>
      <span>{nome}</span>
      <Combobox
        key={ids.join()}
        name={nome}
        ariaLabel={nome}
        placeholder={"Buscar " + nome.toLowerCase()}
        options={items
          .filter((i) => !ids.includes(i.id))
          .map((i) => ({ value: i.id, label: i.nome }))}
        onChange={(id) => id && onChange([...ids, id])}
      />
      <div className={row}>
        {ids.map((id) => (
          <button
            type="button"
            className="flex items-center gap-1 rounded-full bg-surface-muted px-2 py-1 text-xs cursor-pointer"
            key={id}
            onClick={() => onChange(ids.filter((v) => v !== id))}
          >
            {items.find((i) => i.id === id)?.nome ?? "Inativo"}
            <IconX size={14} />
          </button>
        ))}
      </div>
    </div>
  );
}
export function Editor({
  evento,
  data,
  dia,
  close,
  busy,
  erro,
  salvar,
}: {
  evento?: Evento;
  data: Dados;
  dia: string;
  close: () => void;
  busy: boolean;
  erro: ReactNode;
  salvar: (v: object) => void;
}) {
  const [original] = useState(evento);
  const [v, set] = useState<Formulario>(
    original
      ? { ...original, avisar: false }
      : {
          titulo: "",
          categoria: "Reunião",
          descricao: "",
          inicio: dia + "T09:00",
          fim: dia + "T10:00",
          diaInteiro: false,
          link: "",
          local: "",
          todos: true,
          ufs: [],
          setores: [],
          pessoas: [],
          detalhes: true,
          avisar: true,
        },
  );
  const [preview, ver] = useState(false),
    [busca, buscar] = useState(""),
    [msg, erroLocal] = useState("");
  function update(patch: Partial<Formulario>) {
    set({ ...v, ...patch });
    erroLocal("");
  }
  const destino = data.usuarios.filter((p) => publico(v, p));
  function enviar() {
    const result = eventoSchema.safeParse(v);
    if (!result.success) {
      erroLocal(
        !v.titulo.trim()
          ? "Informe o título."
          : !destino.length
            ? "Selecione um público."
            : v.link && !/^https:\/\//.test(v.link)
              ? "Informe um link HTTPS."
              : "Confira as datas e horários. O término deve ser posterior ao início.",
      );
      return;
    }
    salvar({
      ...result.data,
      acao: original ? "editar" : "criar",
      id: original?.id,
      versao: original?.versao,
    });
  }
  function periodo(k: "inicio" | "fim", label: string) {
    return (
      <div className="flex flex-wrap gap-2">
        <label className={field + " min-w-0 flex-1"}>
          {label} *
          <Input
            type="date"
            value={v[k].slice(0, 10)}
            onChange={(e) => {
              const dia = e.target.value;
              update({
                [k]: dia + v[k].slice(-6),
                ...(k === "inicio" && dia > v.fim.slice(0, 10)
                  ? { fim: dia + v.fim.slice(-6) }
                  : {}),
              });
            }}
          />
        </label>
        {!v.diaInteiro && (
          <label className={field}>
            Horário *
            <Input
              type="time"
              value={v[k].slice(11)}
              onChange={(e) =>
                update({ [k]: v[k].slice(0, 11) + e.target.value })
              }
            />
          </label>
        )}
      </div>
    );
  }
  return (
    <Caixa
      titulo={original ? "Editar evento" : "Novo evento"}
      busy={busy}
      erro={
        msg && erro ? (
          <>
            {msg} {erro}
          </>
        ) : (
          msg || erro
        )
      }
      footer={
        <Rodape close={close}>
          <Button onClick={enviar}>
            {original ? "Salvar alterações" : "Publicar evento"}
          </Button>
        </Rodape>
      }
      wide
      close={close}
    >
      <div className="grid gap-6 md:grid-cols-2">
        <div className="grid min-w-0 content-start gap-3">
          <h3 className="font-semibold">Informações do evento</h3>
          <label className={field}>
            Título *
            <Input
              maxLength={150}
              value={v.titulo}
              onChange={(e) => update({ titulo: e.target.value })}
            />
          </label>
          <div className={field}>
            Categoria *
            <Escolha
              label="Categoria"
              options={categorias}
              value={v.categoria}
              onChange={(categoria) =>
                update({ categoria: categoria as Formulario["categoria"] })
              }
            />
          </div>
          <Check
            checked={v.diaInteiro}
            onChange={(diaInteiro) =>
              update({
                diaInteiro,
                inicio:
                  v.inicio.slice(0, 11) + (diaInteiro ? "00:00" : "09:00"),
                fim: v.fim.slice(0, 11) + (diaInteiro ? "00:00" : "10:00"),
              })
            }
          >
            Dia inteiro
          </Check>
          {periodo("inicio", "Início")}
          {periodo("fim", "Término")}
          <small className="text-secondary">Horário de Brasília</small>
          <label className={field}>
            Local
            <Input
              maxLength={300}
              value={v.local}
              onChange={(e) => update({ local: e.target.value })}
            />
          </label>
          <label className={field}>
            Link da reunião
            <Input
              type="url"
              placeholder="https://"
              value={v.link}
              onChange={(e) => update({ link: e.target.value })}
            />
          </label>
          <label className={field}>
            Descrição
            <textarea
              className="rounded-xl border border-border-strong p-3 font-normal"
              rows={3}
              value={v.descricao}
              maxLength={4000}
              onChange={(e) => update({ descricao: e.target.value })}
            />
          </label>
        </div>
        <div className="grid content-start gap-4">
          <h3 className="font-semibold">Público do evento</h3>
          {[true, false].map((todos) => (
            <label key={String(todos)} className={row}>
              <input
                type="radio"
                name="publico"
                className="size-4 accent-accent"
                checked={v.todos === todos}
                onChange={() => update({ todos, detalhes: false })}
              />
              {todos ? "Todos os funcionários" : "Público específico"}
            </label>
          ))}
          {!v.todos && (
            <>
              <Multi
                nome="Estados"
                ids={v.ufs}
                items={ufsLotacao.map((id) => ({
                  id,
                  nome: estadosLotacao[id].nome,
                }))}
                onChange={(ufs) =>
                  update({ ufs: ufs as Formulario["ufs"], detalhes: false })
                }
              />
              <Multi
                nome="Setores"
                ids={v.setores}
                items={data.setores}
                onChange={(setores) => update({ setores, detalhes: false })}
              />
              <Multi
                nome="Funcionários"
                ids={v.pessoas}
                items={data.usuarios}
                onChange={(pessoas) => update({ pessoas, detalhes: false })}
              />
            </>
          )}
          <div className={row + " justify-between text-sm"}>
            <b>
              {destino.length}{" "}
              {destino.length === 1 ? "destinatário" : "destinatários"}
            </b>
            <Button variant="ghost" onClick={() => ver(true)}>
              Ver destinatários
            </Button>
          </div>
          <h3 className="border-t border-border pt-4 font-semibold">
            Notificações e privacidade
          </h3>
          {original ? (
            <p className="text-sm text-secondary">
              Mudanças de horário, data, local ou link serão avisadas pelo sino.
            </p>
          ) : (
            <Check checked={v.avisar} onChange={(avisar) => update({ avisar })}>
              Avisar pelo sino ao publicar
            </Check>
          )}
          <Check
            checked={v.detalhes}
            onChange={(detalhes) => update({ detalhes })}
          >
            Enviar detalhes ao Google Agenda
          </Check>
          <p className="text-sm text-secondary">
            {v.detalhes
              ? "Quem salvar uma cópia no Google receberá título, descrição, local e link."
              : "O Google receberá apenas “CIFRA — Evento interno”, data, horário e link de acesso."}
          </p>
        </div>
      </div>

      {preview && (
        <Caixa titulo="Destinatários do evento" close={() => ver(false)}>
          <Input
            aria-label="Buscar por nome"
            placeholder="Buscar por nome"
            value={busca}
            onChange={(e) => buscar(e.target.value)}
          />
          {destino
            .filter((p) => p.nome.toLowerCase().includes(busca.toLowerCase()))
            .map((p) => (
              <div key={p.id} className="border-b border-border pb-2">
                <b>{p.nome}</b>
                <p className="text-sm text-secondary">
                  {[p.uf, data.setores.find((s) => s.id === p.setorId)?.nome]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            ))}
          <Button onClick={() => ver(false)}>Voltar ao evento</Button>
        </Caixa>
      )}
    </Caixa>
  );
}
