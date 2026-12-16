"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { IconPlus } from "@tabler/icons-react";
import { withCorrelationId } from "@/core/http/correlation-message";

import { MaskedInput } from "@/components/ui/masked-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { usuarioQueryKeys } from "../usuarios.queries";
import type { UsuariosPageData } from "./usuarios-page-content";

const NO_PROFILE = "__sem_perfil__";

export function CriarUsuarioDialog({
  references,
  initialOpen = false,
}: {
  references: UsuariosPageData["references"];
  initialOpen?: boolean;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(initialOpen);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [credential, setCredential] = useState<{
    password: string;
    expiresAt: string;
  } | null>(null);

  function close() {
    if (pending) return;
    setOpen(false);
    setCredential(null);
    setError("");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const form = event.currentTarget;
    const data = new FormData(form);
    const perfilId = data.get("perfilId");
    try {
      const telefoneRaw = String(data.get("telefoneFuncional") ?? "").trim();
      const response = await fetchWithAccessContext("/api/administracao/usuarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          funcionarioId: data.get("funcionarioId"),
          email: data.get("email"),
          perfilId: perfilId === NO_PROFILE ? null : perfilId || null,
          ...(telefoneRaw ? { telefoneFuncional: telefoneRaw } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(
          withCorrelationId(
            result.mensagem || "Não foi possível criar o usuário.",
            result.correlationId,
          ),
        );
        return;
      }
      form.reset();
      setCredential({
        password: result.temporaryPassword,
        expiresAt: result.expiresAt,
      });
      void queryClient.invalidateQueries({ queryKey: usuarioQueryKeys.all });
    } catch {
      setError("Não foi possível criar o usuário.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-accent px-5 text-sm font-bold text-accent-contrast hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/35 active:translate-y-px"
      >
        <IconPlus aria-hidden="true" size={19} /> Criar usuário
      </button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!value) close();
          else setOpen(true);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <div>
              <DialogTitle>
                {credential ? "Usuário criado" : "Criar usuário"}
              </DialogTitle>
              <DialogDescription>
                {credential
                  ? "Copie a senha temporária agora. Ela não será mostrada novamente."
                  : "Vincule um funcionário e defina o acesso inicial."}
              </DialogDescription>
            </div>
          </DialogHeader>
          {credential ? (
            <div className="space-y-4 p-5 sm:p-7">
              <p className="text-sm text-secondary">
                A senha temporária vence em{" "}
                {new Date(credential.expiresAt).toLocaleString("pt-BR")}.
              </p>
              <code
                className="block select-all break-all rounded-xl border border-border bg-surface-muted p-4 text-lg font-semibold"
                aria-label="Senha temporária"
              >
                {credential.password}
              </code>
              <button
                type="button"
                onClick={close}
                className="rounded-xl border border-border-strong px-4 py-2 text-sm font-semibold"
              >
                Fechar
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4 p-5 sm:p-7">
              <label className="block space-y-2 text-sm font-medium">
                <span>Funcionário</span>
                <Select name="funcionarioId" required defaultValue="">
                  <SelectTrigger aria-label="Funcionário">
                    <SelectValue placeholder="Selecione um funcionário" />
                  </SelectTrigger>
                  <SelectContent>
                    {references.funcionarios.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="block space-y-2 text-sm font-medium">
                <span>E-mail corporativo</span>
                <input
                  name="email"
                  type="email"
                  autoComplete="off"
                  required
                  maxLength={320}
                  placeholder="pessoa@cifraengenharia.com.br"
                  className="h-11 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm outline-none focus:border-focus"
                />
              </label>
              <MaskedInput
                label="Telefone funcional (opcional)"
                mask="celular"
                name="telefoneFuncional"
              />
              <label className="block space-y-2 text-sm font-medium">
                <span>Perfil inicial (opcional)</span>
                <Select name="perfilId" defaultValue={NO_PROFILE}>
                  <SelectTrigger aria-label="Perfil inicial opcional">
                    <SelectValue placeholder="Sem perfil" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_PROFILE}>Sem perfil</SelectItem>
                    {references.perfis.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
                <button
                  type="button"
                  onClick={close}
                  disabled={pending}
                  className="min-h-11 rounded-xl border border-border-strong px-5 text-sm font-semibold text-secondary outline-none transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:ring-4 focus-visible:ring-focus/25 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="min-h-11 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-contrast outline-none transition-opacity hover:opacity-90 focus-visible:ring-4 focus-visible:ring-focus/30 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {pending ? <LoadingLabel>Criando...</LoadingLabel> : "Criar usuário"}
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
