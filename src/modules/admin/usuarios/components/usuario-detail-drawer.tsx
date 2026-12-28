"use client";

import { LoadingIndicator, LoadingLabel } from "@/components/ui/loading-indicator";
import { IconEye, IconPencil, IconX } from "@tabler/icons-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { UltimoLogin } from "./ultimo-login";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { withCorrelationId } from "@/core/http/correlation-message";
import { formatMaskedInput } from "@/core/forms/input-masks";
import { formatarTelefoneFuncional } from "@/modules/mapa-usuarios/mapa-usuarios.schemas";
import { mapaUsuariosQueryKeys } from "@/modules/mapa-usuarios/mapa-usuarios.queries";

import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { usuarioDetailQueryOptions, usuarioQueryKeys } from "../usuarios.queries";
import { UsuarioSenhaDialog } from "./usuario-senha-dialog";
import { UsuarioVinculoField, type FuncionarioOpcao } from "./usuario-vinculo-field";

export function UsuarioDetailDrawer({
  id,
  label,
  funcionarios,
}: {
  funcionarios?: FuncionarioOpcao[];
  id: string;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [senhaEmail, setSenhaEmail] = useState<string | null>(null);
  // Vaul/Radix and Base UI have independent modal focus/dismissal scopes.
  // Unmount the drawer while confirming so only one scope owns the page.
  if (senhaEmail !== null)
    return (
      <UsuarioSenhaDialog
        id={id}
        email={senhaEmail}
        onClose={() => setSenhaEmail(null)}
      />
    );
  return (
    <Drawer open={open} onOpenChange={setOpen} direction="right">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-secondary hover:bg-surface-strong"
      >
        <IconEye aria-hidden="true" size={16} />
        Detalhes
      </button>
      <DrawerContent className="max-w-2xl">
        <DrawerHeader>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-foreground">
              Administração
            </p>
            <DrawerTitle className="mt-1">Detalhes do usuário</DrawerTitle>
            <DrawerDescription className="mt-1">
              Consulte os dados e acessos administrativos de {label}.
            </DrawerDescription>
          </div>
          <DrawerClose
            aria-label="Fechar"
            className="grid size-10 cursor-pointer place-items-center rounded-xl text-muted hover:bg-surface-strong"
          >
            <IconX aria-hidden="true" size={20} />
          </DrawerClose>
        </DrawerHeader>
        <DrawerBody>
          {open ? (
            <UsuarioDetailContent id={id} funcionarios={funcionarios} onRedefinirSenha={setSenhaEmail} />
          ) : null}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}

function UsuarioDetailContent({
  id,
  funcionarios,
  onRedefinirSenha,
}: {
  funcionarios?: FuncionarioOpcao[];
  id: string;
  onRedefinirSenha: (email: string) => void;
}) {
  const query = useQuery(usuarioDetailQueryOptions(id));
  if (query.isPending)
    return (
      <LoadingIndicator label="Carregando detalhes do usuário" className="min-h-48" />
    );
  if (query.isError)
    return (
      <div
        role="alert"
        className="rounded-xl border border-danger/35 bg-danger-soft p-4 text-sm text-danger-foreground"
      >
        <p className="font-semibold">Não foi possível carregar os detalhes</p>
        <p className="mt-1">{query.error.message}</p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="mt-3 font-semibold underline"
        >
          Tentar novamente
        </button>
      </div>
    );
  const user = query.data;
  return (
    <div className="space-y-6">
      <Section title="Cadastro">
        <Field label="E-mail" value={user.email} />
        <Field
          label="Funcionário vinculado"
          wide
          value={funcionarios && user.tipo === "REGULAR" && user.versao ? (
            <UsuarioVinculoField key={user.versao} user={user} versao={user.versao} funcionarios={funcionarios} />
          ) : user.funcionario?.nome ?? "Não vinculado"}
        />
        <Field
          label="Telefone funcional"
          value={
            <TelefoneFuncionalField
              userId={user.id}
              value={user.telefoneFuncional ?? null}
              versao={user.versao}
              canEdit={Boolean(user.capabilities.editarTelefoneFuncional)}
            />
          }
        />
        <Field label="Status" value={labelEnum(user.status)} />
        <Field
          label="Tipo"
          value={user.tipo === "ADMIN" ? "Administrador" : "Regular"}
        />
        <Field
          label="Último login"
          value={<UltimoLogin value={user.ultimoLogin} />}
        />
      </Section>
      <Section title="Perfis e permissões efetivas">
        <Field
          label="Perfis"
          value={
            user.perfis
              .map(
                (perfil) => `${perfil.nome}${perfil.ativo ? "" : " (inativo)"}`,
              )
              .join(", ") || "Sem perfil"
          }
          wide
        />
        <List label="Permissões efetivas" values={user.permissoesEfetivas} />
      </Section>
      <Section title="Senha temporária">
        {user.senhaTemporaria ? (
          <>
            <Field
              label="Situação"
              value={labelEnum(user.senhaTemporaria.status)}
            />
            <Field
              label="Expira em"
              value={formatDate(user.senhaTemporaria.expiraEm)}
            />
            <Field
              label="Tentativas falhas"
              value={String(user.senhaTemporaria.tentativasFalhas)}
            />
          </>
        ) : (
          <Field
            label="Situação"
            value="Nenhuma senha temporária registrada"
            wide
          />
        )}
      </Section>
      {user.capabilities.redefinirSenha ? (
        <button
          type="button"
          onClick={() => onRedefinirSenha(user.email)}
          className="min-h-11 cursor-pointer rounded-xl border border-border-strong px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Redefinir senha
        </button>
      ) : null}
      <section>
        <h2 className="text-base font-semibold text-foreground">
          Histórico administrativo
        </h2>
        {user.historico.length ? (
          <ol className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border">
            {user.historico.map((item) => (
              <li key={item.id} className="bg-surface px-4 py-3">
                <p className="font-semibold text-foreground">
                  {labelEnum(item.acao)}
                  {item.incorporado ? (
                    <span className="block break-all text-xs">
                      Executado por {item.executor} · Incorporando {item.incorporado}
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {item.modulo} · {formatDate(item.createdAt)}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 rounded-xl border border-border bg-surface-muted p-4 text-sm text-muted">
            Nenhum histórico administrativo encontrado.
          </p>
        )}
      </section>
    </div>
  );
}
function TelefoneFuncionalField({
  userId,
  value,
  versao,
  canEdit,
}: {
  userId: string;
  value: string | null;
  versao?: number;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [inputValue, setInputValue] = useState(() =>
    formatMaskedInput("celular", value ?? ""),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!versao) return;
    setError("");
    setPending(true);
    try {
      const response = await fetchWithAccessContext(
        `/api/administracao/usuarios/${userId}/telefone-funcional`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            telefoneFuncional: inputValue.trim() || null,
            versao,
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        setError(
          withCorrelationId(
            result.mensagem || "Não foi possível atualizar o telefone funcional.",
            result.correlationId,
          ),
        );
        return;
      }
      setEditing(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: usuarioQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: mapaUsuariosQueryKeys.all }),
      ]);
    } catch {
      setError("Não foi possível atualizar o telefone funcional.");
    } finally {
      setPending(false);
    }
  }

  if (!editing) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <span>{formatarTelefoneFuncional(value) ?? "Não informado"}</span>
        {canEdit && versao ? (
          <button
            type="button"
            onClick={() => {
              setInputValue(formatMaskedInput("celular", value ?? ""));
              setError("");
              setEditing(true);
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border-strong px-2 py-1 text-xs font-semibold text-secondary transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <IconPencil aria-hidden="true" size={14} />
            Editar
          </button>
        ) : null}
      </span>
    );
  }

  return (
    <form onSubmit={save} className="space-y-2">
      <input
        type="tel"
        inputMode="tel"
        maxLength={15}
        aria-label="Telefone funcional"
        placeholder="(00) 00000-0000"
        value={inputValue}
        onChange={(event) =>
          setInputValue(formatMaskedInput("celular", event.currentTarget.value))
        }
        className="h-10 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground outline-none focus:border-focus focus:ring-2 focus:ring-focus/25"
      />
      {error ? (
        <p role="alert" className="text-xs text-danger-foreground">
          {error}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={pending}
          className="cursor-pointer rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? <LoadingLabel>Salvando...</LoadingLabel> : "Salvar"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setEditing(false);
            setError("");
          }}
          className="cursor-pointer rounded-lg border border-border-strong px-3 py-1.5 text-xs font-semibold text-secondary hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-4">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">{children}</dl>
    </section>
  );
}
function Field({
  label,
  value,
  wide = false,
}: {
  label: string;
  value: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-secondary">{value}</dd>
    </div>
  );
}
function List({ label, values }: { label: string; values: string[] }) {
  return (
    <div className="sm:col-span-2">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </dt>
      <dd className="mt-2 flex flex-wrap gap-2">
        {values.length ? (
          values.map((value) => (
            <span
              key={value}
              className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent-foreground"
            >
              {value}
            </span>
          ))
        ) : (
          <span className="text-sm text-muted">Nenhuma permissão efetiva</span>
        )}
      </dd>
    </div>
  );
}
function labelEnum(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(" ");
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}
