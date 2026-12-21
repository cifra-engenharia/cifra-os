"use client";
import { useState } from "react";
import { IconPlus, IconPencil } from "@tabler/icons-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { LoadingIndicator } from "@/components/ui/loading-indicator";
import {
  Caixa,
  Escolha,
  Rodape,
  row,
  card,
  useDados,
  field,
} from "@/modules/calendario/ui";
import type { Setor } from "@/modules/calendario/service";
export function Setores() {
  const { data, error, enviar, busy, erro, setErro } = useDados<{
    setores: Setor[];
    grants: string[];
  }>("setores");
  const [busca, buscar] = useState(""),
    [situacao, filtrar] = useState("Todos"),
    [item, abrir] = useState<Partial<Setor> | null>(null);
  if (!data)
    return error ? (
      <p role="alert">{error.message}</p>
    ) : (
      <LoadingIndicator label="Carregando setores" />
    );
  const pode = (a: string) =>
    data.grants.includes("*") || data.grants.includes("rh.setores." + a);
  const lista = data.setores.filter(
    (s) =>
      s.nome.toLowerCase().includes(busca.trim().toLowerCase()) &&
      (situacao === "Todos" || s.ativo === (situacao === "Ativos")),
  );
  function close() {
    abrir(null);
    setErro("");
  }
  return (
    <section className="grid gap-5 p-4 sm:p-8">
      <div className={row + " justify-between"}>
        <h1 className="text-3xl font-bold">Setores</h1>
        {pode("criar") && (
          <Button onClick={() => abrir({ nome: "", ativo: true })}>
            <IconPlus size={18} />
            Novo setor
          </Button>
        )}
      </div>
      <div className={card + " min-w-0 overflow-hidden"}>
        <div className={row + " p-4"}>
          <Input
            className="max-w-sm"
            placeholder="Buscar por nome"
            aria-label="Buscar setor"
            value={busca}
            onChange={(e) => buscar(e.target.value)}
          />
          <div>
            <Escolha
              value={situacao}
              onChange={filtrar}
              label="Situação"
              options={["Todos", "Ativos", "Inativos"]}
            />
          </div>
        </div>
        <div className="overflow-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-surface-muted">
              <tr>
                {[
                  "Nome",
                  "Vínculos ativos",
                  "Situação",
                  "Atualizado em",
                  "Ações",
                ].map((s) => (
                  <th key={s} className="p-4">
                    {s}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lista.map((s) => (
                <tr key={s.id} className="border-t border-border">
                  <td className="p-4 font-semibold">{s.nome}</td>
                  <td className="p-4">{s._count.vinculos}</td>
                  <td className="p-4">
                    <span
                      className={
                        "rounded-full px-3 py-1 " +
                        (s.ativo
                          ? "bg-success-soft text-success-foreground"
                          : "bg-surface-muted")
                      }
                    >
                      {s.ativo ? "Ativo" : "Inativo"}
                    </span>
                  </td>
                  <td className="p-4">
                    {new Date(s.atualizado).toLocaleDateString("pt-BR")}
                  </td>
                  <td>
                    {pode("editar") && (
                      <Button
                        variant="ghost"
                        aria-label={"Editar " + s.nome}
                        onClick={() => abrir(s)}
                      >
                        <IconPencil size={18} />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-border p-4 text-sm">
          {lista.length} registros
        </p>
      </div>
      {item && (
        <Caixa
          titulo={item.id ? "Editar setor" : "Novo setor"}
          close={close}
          busy={busy}
          erro={erro}
        >
          <label className={field}>
            Nome do setor *
            <Input
              value={item.nome}
              maxLength={120}
              onChange={(e) => abrir({ ...item, nome: e.target.value })}
            />
          </label>
          <Escolha
            label="Situação"
            value={item.ativo ? "Ativo" : "Inativo"}
            options={["Ativo", "Inativo"]}
            onChange={(v) => abrir({ ...item, ativo: v === "Ativo" })}
          />
          <p className="text-sm text-secondary">
            Ao inativar, os vínculos existentes serão preservados.
          </p>
          <Rodape close={close}>
            <Button
              disabled={!item.nome?.trim()}
              onClick={() => enviar(item, close)}
            >
              {item.id ? "Salvar alterações" : "Cadastrar setor"}
            </Button>
          </Rodape>
        </Caixa>
      )}
    </section>
  );
}
