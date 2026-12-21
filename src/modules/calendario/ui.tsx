"use client";
import { Falha } from "./service";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { IconX } from "@tabler/icons-react";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogClose,
} from "@/components/ui/dialog";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { useAccessContext } from "@/modules/auth/incorporacao/incorporacao.client";
export const card = "rounded-2xl border border-border bg-surface shadow-sm";
export const row = "flex flex-wrap items-center gap-2";
export const field = "grid gap-1.5 text-sm font-semibold";
export async function api(url: string, body?: object) {
  const res = await fetchWithAccessContext("/api/calendario?" + url, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await res.json();
  if (!res.ok)
    throw new Falha(
      data.mensagem || "Não foi possível concluir a operação.",
      res.status,
    );
  return data;
}
export function useDados<T>(url: string, manterDuranteTroca = false) {
  const ctx = useAccessContext();
  const q = useQuery<T>({
    queryKey: ["calendario", ctx, url],
    queryFn: () => api(url),
    placeholderData: (anterior, consulta) =>
      manterDuranteTroca && consulta?.queryKey[1] === ctx
        ? anterior
        : undefined,
    gcTime: 0,
    refetchInterval: 60000,
    retry: false,
  });
  const [erro, setErro] = useState(""),
    [busy, setBusy] = useState(false);
  async function enviar(body: object, done?: () => void) {
    if (busy) return;
    setBusy(true);
    setErro("");
    try {
      const res = await api(url, body);
      if (res.url) {
        location.assign(res.url);
        return;
      }
      await q.refetch();
      done?.();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao salvar.");
      if (e instanceof Falha && [403, 409].includes(e.status))
        await q.refetch();
    } finally {
      setBusy(false);
    }
  }
  return { ...q, enviar, busy, erro, setErro };
}
export function Escolha({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: readonly string[];
  onChange: (s: string) => void;
  label: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((s) => (
          <SelectItem value={s} key={s}>
            {s}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
      <Checkbox
        checked={checked}
        onCheckedChange={(v) => onChange(v === true)}
      />
      {children}
    </label>
  );
}
export function Caixa({
  titulo,
  close,
  children,
  erro,
  footer,
  wide = false,
  busy = false,
}: {
  titulo: string;
  close: () => void;
  children: ReactNode;
  erro?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  busy?: boolean;
}) {
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) close();
      }}
    >
      <DialogContent className={wide ? "max-w-5xl!" : "max-w-xl!"}>
        <DialogHeader className="flex flex-row items-center justify-between border-b border-border p-5">
          <DialogTitle>{titulo}</DialogTitle>
          <DialogClose
            aria-label="Fechar"
            disabled={busy}
            className="cursor-pointer"
          >
            <IconX size={20} />
          </DialogClose>
        </DialogHeader>
        <div className="overflow-y-auto p-5 sm:p-6">
          <fieldset className="grid min-w-0 gap-4" disabled={busy}>
            {children}
          </fieldset>
        </div>
        {erro && (
          <div
            role="alert"
            className="bg-danger-soft p-4 text-danger-foreground"
          >
            {erro}
          </div>
        )}
        {footer && (
          <fieldset disabled={busy} className="shrink-0 px-5 pb-4">
            {footer}
          </fieldset>
        )}
        {busy && (
          <p role="status" className="p-3">
            Salvando…
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
export function Rodape({
  close,
  children,
}: {
  close: () => void;
  children: ReactNode;
}) {
  return (
    <div className={row + " justify-end border-t border-border pt-4"}>
      <Button variant="outline" onClick={close}>
        Voltar
      </Button>
      {children}
    </div>
  );
}
