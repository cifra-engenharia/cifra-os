"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  IconPlus,
  IconPencil,
  IconEye,
  IconEyeOff,
  IconTrash,
} from "@tabler/icons-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectItem,
  SelectContent,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { LoadingLabel } from "@/components/ui/loading-indicator";
import { toast } from "@/components/ui/toast";
import { PageContainer } from "@/core/layout/page-container";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import {
  type Cadastro,
  type Comando,
  filtrar,
  rua,
  exibirCep,
} from "./service";

export type Direitos = {
  editar: boolean;
  alterar: boolean;
  estados: { uf: string; nome: string }[];
};
type Item = Omit<Cadastro, "clientes" | "contratos">;
export const rota = "/gti/enderecos";
export const api = "/api/gti/enderecos";
const tipos = {
  TODOS: "Todos",
  ATIVO: "Ativos",
  RASCUNHO: "Rascunhos",
  INATIVO: "Inativos",
};
export async function gravar(
  cmd: Comando,
): Promise<{ id: string; versao: number }> {
  const r = await fetchWithAccessContext(api, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  const result = await r.json();
  if (!r.ok)
    throw Error(result.mensagem || "Falha ao salvar. Recarregue a página.");
  return result;
}
export function Estado({
  estados,
  uf,
  onChange,
  todos = false,
  disabled = false,
}: {
  estados: Direitos["estados"];
  uf: string;
  onChange: (v: string) => void;
  todos?: boolean;
  disabled?: boolean;
}) {
  return (
    <Select
      disabled={disabled}
      value={uf || "todos"}
      onValueChange={(v) => onChange(v === "todos" ? "" : v)}
    >
      <SelectTrigger aria-label="Estado" className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="todos">
          {todos ? "Todos os estados" : "Selecione"}
        </SelectItem>
        {estados.map((e) => (
          <SelectItem value={e.uf} key={e.uf}>
            {e.nome}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export function Situacao({ valor }: { valor: string }) {
  return (
    <span
      className={
        "rounded-lg px-2 py-1 text-xs font-semibold " +
        (valor === "ATIVO"
          ? "bg-success-soft text-success-foreground"
          : "bg-surface-muted text-secondary")
      }
    >
      {valor === "ATIVO"
        ? "Ativo"
        : valor === "INATIVO"
          ? "Inativo"
          : "Rascunho"}
    </span>
  );
}
export function Publicar({
  d,
  disabled = false,
  excluir = false,
}: {
  d: Item;
  disabled?: boolean;
  excluir?: boolean;
}) {
  const [confirmado, setConfirmado] = useState(false);
  const [erro, setErro] = useState("");
  const [aberto, abrir] = useState(false),
    [ocupado, aguardar] = useState(false);
  const router = useRouter();
  const ativo = d.situacao === "ATIVO";
  const acao = excluir
    ? "Excluir"
    : ativo
      ? "Inativar"
      : d.situacao === "INATIVO"
        ? "Reativar"
        : "Ativar";
  async function confirmar() {
    if (ocupado || (excluir && !confirmado)) return;
    setErro("");
    aguardar(true);
    try {
      await gravar(
        excluir
          ? { acao: "excluir", id: d.id, versao: d.versao, confirmado: true }
          : {
              acao: ativo ? "inativar" : "ativar",
              id: d.id,
              versao: d.versao,
            },
      );
      toast.success(
        excluir
          ? "Endereço excluído."
          : ativo
            ? "Endereço inativado."
            : "Endereço ativado.",
      );
      abrir(false);
      router.refresh();
    } catch (e) {
      setErro(
        e instanceof Error ? e.message : "Falha ao atualizar o endereço.",
      );
    } finally {
      aguardar(false);
    }
  }
  return (
    <>
      <Button
        className={
          excluir
            ? "min-h-10! px-3! text-danger hover:bg-danger-soft!"
            : "min-h-10! flex-1 sm:flex-none"
        }
        aria-label={excluir ? "Excluir " + d.nome : undefined}
        title={excluir ? "Excluir endereço" : undefined}
        disabled={disabled || ocupado}
        variant="outline"
        onClick={() => {
          setConfirmado(false);
          setErro("");
          abrir(true);
        }}
      >
        {excluir ? (
          <IconTrash size={17} />
        ) : ativo ? (
          <IconEyeOff size={17} />
        ) : (
          <IconEye size={17} />
        )}
        {!excluir && acao}
      </Button>
      <Dialog
        open={aberto}
        onOpenChange={(v) => {
          if (!ocupado) abrir(v);
        }}
      >
        <DialogContent className="max-w-md! overflow-y-auto!">
          <DialogHeader className="flex-col gap-2! border-0! p-5! sm:p-6!">
            <DialogTitle className="w-full wrap-anywhere">
              {acao} {d.nome}?
            </DialogTitle>
            <DialogDescription className="leading-relaxed text-secondary!">
              {excluir
                ? "O endereço e seus vínculos serão removidos permanentemente. Os clientes, contratos e registros de auditoria serão preservados."
                : ativo
                  ? "O endereço deixará de aparecer no menu geral."
                  : "Todos os colaboradores poderão consultar este endereço."}
            </DialogDescription>
          </DialogHeader>
          {excluir && (
            <label className="mx-5 mb-5 flex cursor-pointer items-start gap-3 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger-foreground sm:mx-6">
              <Checkbox
                checked={confirmado}
                onCheckedChange={(v) => setConfirmado(v === true)}
                disabled={ocupado}
              />
              Entendo que esta ação não pode ser desfeita.
            </label>
          )}
          {erro && (
            <p role="alert" className="px-5 pb-4 text-sm text-danger sm:px-6">
              {erro}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3 border-t border-border bg-surface-muted px-5 py-4 sm:px-6">
            <Button
              variant="outline"
              className="min-h-10! max-sm:flex-1"
              disabled={ocupado}
              onClick={() => abrir(false)}
            >
              Cancelar
            </Button>
            <Button
              className={
                "min-h-10! max-sm:flex-1 " +
                (excluir
                  ? "bg-danger! text-danger-contrast! hover:bg-danger-hover!"
                  : "")
              }
              disabled={ocupado || (excluir && !confirmado)}
              onClick={confirmar}
            >
              {ocupado ? (
                <LoadingLabel>
                  {excluir ? "Excluindo…" : "Alterando…"}
                </LoadingLabel>
              ) : (
                acao
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
export function Gestao({
  lista,
  estados,
  editar,
  alterar,
}: Direitos & { lista: Item[] }) {
  const p = useSearchParams();
  const t = p.get("situacao");
  const [q, buscar] = useState(p.get("q") || ""),
    [uf, selecionar] = useState(p.get("uf") || ""),
    [tipo, setTipo] = useState(t && Object.hasOwn(tipos, t) ? t : "ATIVO");
  const params = new URLSearchParams({ situacao: tipo, uf, q });
  const destino = (id: string) => rota + "/" + id + "?" + params;
  const filtrados = filtrar(lista, uf, q).filter((d) => !uf || uf === d.uf);
  const porTipo = (v: string) =>
    filtrados.filter((d) => v === "TODOS" || v === d.situacao);
  const resultado = porTipo(tipo);
  return (
    <PageContainer>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Gestão de endereços
        </h1>
        {editar && (
          <Link className={buttonClassName()} href={destino("novo")}>
            <IconPlus size={19} />
            Novo endereço
          </Link>
        )}
      </div>
      <section className="divide-y divide-border rounded-2xl border border-border bg-surface">
        <div className="space-y-4 p-4 sm:p-5">
          <h2 className="text-lg font-semibold">Endereços cadastrados</h2>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              type="search"
              className="min-w-0 flex-[1_1_16rem]"
              aria-label="Buscar endereços"
              placeholder="Buscar por unidade, cidade ou CEP"
              value={q}
              onChange={(e) => buscar(e.target.value)}
            />
            <div className="w-full sm:w-48">
              <Estado todos estados={estados} uf={uf} onChange={selecionar} />
            </div>
            <div className="grid w-full grid-cols-2 gap-1 rounded-xl border border-border bg-background p-1 sm:w-auto sm:grid-cols-4">
              {Object.entries(tipos).map(([k, t]) => (
                <Button
                  key={k}
                  variant="ghost"
                  className="min-h-10! border border-transparent px-2! text-xs! aria-pressed:border-accent-border aria-pressed:bg-accent-soft"
                  aria-pressed={tipo === k}
                  onClick={() => setTipo(k)}
                >
                  {t} <span>{porTipo(k).length}</span>
                </Button>
              ))}
            </div>
          </div>
        </div>
        {resultado.length === 0 && (
          <p className="p-6 text-sm">
            Nenhum endereço encontrado para esses filtros.
          </p>
        )}
        {resultado.map((d) => (
          <div
            key={d.id}
            className="flex flex-wrap items-center gap-3 p-4 text-sm sm:px-5"
          >
            <div className="min-w-0 flex-1 wrap-anywhere">
              <Link
                className="font-semibold hover:underline"
                href={destino(d.id)}
              >
                {d.nome}
              </Link>
              <p className="text-secondary">
                {[d.cidade, d.uf].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="order-3 w-full wrap-anywhere md:order-none md:w-1/3">
              {[rua(d), d.bairro].filter(Boolean).join(" · ")}
              {d.cep && (
                <p className="text-secondary">CEP {exibirCep(d.cep)}</p>
              )}
            </div>
            <Situacao valor={d.situacao} />
            <div className="order-4 flex w-full flex-wrap gap-2 md:w-auto">
              {editar && (
                <Link
                  className={buttonClassName(
                    "outline",
                    "min-h-10! flex-1 md:flex-none",
                  )}
                  href={destino(d.id)}
                >
                  <IconPencil size={17} />
                  Editar
                </Link>
              )}
              {alterar && <Publicar d={d} />}
              {editar && alterar && <Publicar d={d} excluir />}
            </div>
          </div>
        ))}
      </section>
    </PageContainer>
  );
}
