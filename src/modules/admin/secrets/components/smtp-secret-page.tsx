"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { IconArrowLeft, IconLock } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { PageContainer } from "@/core/layout/page-container";

type Metadata = {
  versao: number;
  revisao: number;
  status: "VALIDA" | "INVALIDA";
  ativa: boolean;
  createdAt: string;
  updatedAt: string;
  validatedAt: string;
  responsavelNome: string;
};
const endpoint = "/api/administracao/secrets";
export function SmtpSecretPage() {
  const [data, setData] = useState<Metadata | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const feedback = useRef<HTMLParagraphElement>(null);
  const [confirm, setConfirm] = useState(false);
  const password = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (message && !busy) feedback.current?.focus();
  }, [message, busy]);
  async function load() {
    const response = await fetchWithAccessContext(endpoint, {
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error();
    setData(await response.json());
    setLoaded(true);
  }
  useEffect(() => {
    const controller = new AbortController();
    void fetchWithAccessContext(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((result) => {
        setData(result);
        setLoaded(true);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage("Não foi possível carregar a credencial.");
      });
    return () => controller.abort();
  }, []);
  async function perform(input: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetchWithAccessContext(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
      const result = await response.json();
      if (!response.ok) {
        setFailed(true);
        setMessage(result.mensagem ?? "Não foi possível concluir a operação.");
        if (response.status === 409) await load();
        return;
      }
      setData(result);
      setConfirm(false);
      setMessage(
        result.resultado === "INCONCLUSIVA"
          ? "Validação inconclusiva. O estado anterior foi preservado."
          : input.acao === "salvar"
            ? "Senha validada e salva. Confira a versão e a fonte de envio acima."
            : input.acao === "ativar"
              ? "Senha administrada ativada para os próximos envios."
              : result.status === "INVALIDA"
                ? "Autenticação recusada. A credencial foi bloqueada."
                : "Senha validada novamente.",
      );
    } catch {
      setFailed(true);
      setMessage(
        "Não foi possível concluir a operação. Atualize a tela antes de tentar novamente.",
      );
    } finally {
      if (password.current) password.current.value = "";
      setBusy(false);
    }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const senha = password.current?.value ?? "";
    if (password.current) password.current.value = "";
    void perform({ acao: "salvar", senha, revisao: data?.revisao ?? null });
  }
  const date = (value: string) => new Date(value).toLocaleString("pt-BR");
  return (
    <PageContainer>
      <section className="max-w-5xl space-y-6">
        <header className="space-y-3">
          <Link
            href="/administracao/secrets"
            className="inline-flex min-h-10 items-center gap-2 text-sm text-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-focus"
          >
            <IconArrowLeft size={16} aria-hidden="true" />
            Secrets
          </Link>
          <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
            <span className="grid size-12 place-items-center rounded-xl bg-accent-soft text-accent-foreground">
              <IconLock size={24} aria-hidden="true" />
            </span>
            Senha SMTP
          </h1>
          <p className="mt-2 text-secondary">
            Gerencie a senha usada para enviar os e-mails do sistema.
          </p>
        </header>
        {!loaded ? (
          <Button
            variant="outline"
            onClick={() =>
              void load().catch(() =>
                setMessage("Não foi possível carregar a credencial."),
              )
            }
          >
            Carregar credencial
          </Button>
        ) : (
          <>
            <Card className="p-5 sm:p-6">
              <h2 className="font-semibold">Credencial atual</h2>
              {data ? (
                <dl className="mt-5 grid gap-x-6 gap-y-5 text-sm sm:grid-cols-2 lg:grid-cols-4 [&_dt]:text-muted [&_dd]:mt-1 [&_dd]:font-medium">
                  <div>
                    <dt>Tipo</dt>
                    <dd>SMTP</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      <Badge
                        variant={
                          data.status === "VALIDA" ? "success" : "danger"
                        }
                      >
                        {data.status === "VALIDA" ? "Validada" : "Bloqueada"}
                      </Badge>
                    </dd>
                  </div>
                  <div>
                    <dt>Versão</dt>
                    <dd>
                      <Badge>Versão {data.versao}</Badge>
                    </dd>
                  </div>
                  <div>
                    <dt>Fonte de envio</dt>
                    <dd>
                      <Badge variant={data.ativa ? "accent" : "neutral"}>
                        {data.ativa
                          ? "Senha administrada"
                          : "Configuração anterior"}
                      </Badge>
                    </dd>
                  </div>
                  <div>
                    <dt>Criação</dt>
                    <dd>{date(data.createdAt)}</dd>
                  </div>
                  <div>
                    <dt>Atualização</dt>
                    <dd>{date(data.updatedAt)}</dd>
                  </div>
                  <div>
                    <dt>Última validação conclusiva</dt>
                    <dd>{date(data.validatedAt)}</dd>
                  </div>
                  <div className="break-words">
                    <dt>Responsável</dt>
                    <dd>{data.responsavelNome}</dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-3">
                  Nenhuma senha cadastrada. O envio mantém a configuração
                  anterior.
                </p>
              )}
            </Card>
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <Card className="p-5 sm:p-6">
                <form
                  method="post"
                  action={endpoint}
                  onSubmit={save}
                  autoComplete="off"
                  className="space-y-3"
                >
                  <h2 className="font-semibold">
                    {data ? "Substituir senha" : "Cadastrar senha"}
                  </h2>
                  <label htmlFor="smtp-password" className="block">
                    Nova senha SMTP (obrigatória)
                  </label>
                  <p id="smtp-help" className="text-sm text-secondary">
                    A senha será validada antes de salvar, sem enviar e-mail.
                    Depois de salva, não poderá ser visualizada.
                  </p>
                  <Input
                    ref={password}
                    id="smtp-password"
                    name="senha"
                    type="password"
                    required
                    maxLength={4096}
                    autoComplete="off"
                    spellCheck={false}
                    aria-describedby="smtp-help"
                    disabled={busy}
                  />
                  <Button type="submit" disabled={busy}>
                    {busy ? <LoadingLabel>Aguarde…</LoadingLabel> : "Validar e salvar"}
                  </Button>
                </form>
              </Card>
              {data && (
                <Card className="space-y-4 p-5 sm:p-6">
                  <h2 className="font-semibold">Uso nos envios</h2>
                  <p className="text-sm leading-6 text-secondary">
                    {data.ativa
                      ? "Os próximos envios usam exclusivamente a senha administrada."
                      : "Valide a credencial e confirme quando ela deve passar a ser utilizada."}
                  </p>
                  <Button
                    type="button"
                    disabled={busy}
                    variant="outline"
                    onClick={() =>
                      void perform({ acao: "revalidar", revisao: data.revisao })
                    }
                  >
                    Validar novamente
                  </Button>
                  {!data.ativa && data.status === "VALIDA" && (
                    <div className="space-y-3">
                      <label
                        htmlFor="smtp-activation"
                        className="flex min-h-12 cursor-pointer items-center gap-3 text-sm leading-6"
                      >
                        <Checkbox
                          id="smtp-activation"
                          name="confirmada"
                          checked={confirm}
                          onCheckedChange={setConfirm}
                          disabled={busy}
                        />
                        Confirmo o uso exclusivo desta senha nos próximos
                        envios.
                      </label>
                      <p className="text-sm text-secondary">
                        Após ativar, falhas desta credencial interrompem os
                        envios. Não haverá retorno automático à senha anterior.
                      </p>
                      <Button
                        type="button"
                        disabled={busy || !confirm}
                        variant="outline"
                        onClick={() =>
                          void perform({
                            acao: "ativar",
                            revisao: data.revisao,
                            confirmada: true,
                          })
                        }
                      >
                        Ativar senha administrada
                      </Button>
                    </div>
                  )}
                </Card>
              )}
            </div>
          </>
        )}
        {message && (
          <p
            ref={feedback}
            role={failed ? "alert" : "status"}
            tabIndex={-1}
            className="rounded-lg border border-border bg-accent-soft p-4 text-sm font-medium text-foreground focus:outline-2 focus:outline-offset-2"
          >
            {message}
          </p>
        )}
      </section>
    </PageContainer>
  );
}
