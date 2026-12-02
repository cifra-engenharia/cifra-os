"use client";

import { IconEye, IconX } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { UltimoLogin } from "./ultimo-login";

import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { usuarioDetailQueryOptions } from "../usuarios.queries";
import { UsuarioSenhaDialog } from "./usuario-senha-dialog";

export function UsuarioDetailDrawer({
  id,
  label,
}: {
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
            <UsuarioDetailContent id={id} onRedefinirSenha={setSenhaEmail} />
          ) : null}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}

function UsuarioDetailContent({
  id,
  onRedefinirSenha,
}: {
  id: string;
  onRedefinirSenha: (email: string) => void;
}) {
  const query = useQuery(usuarioDetailQueryOptions(id));
  if (query.isPending)
    return (
      <div aria-label="Carregando detalhes do usuário" className="space-y-4">
        <div className="h-24 animate-pulse rounded-xl bg-surface-strong" />
        <div className="h-40 animate-pulse rounded-xl bg-surface-strong" />
      </div>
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
          value={user.funcionario?.nome ?? "Não vinculado"}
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
