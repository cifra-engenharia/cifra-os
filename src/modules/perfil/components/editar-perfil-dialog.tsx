"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { UsuarioAvatar } from "@/components/ui/usuario-avatar";
import { formatMaskedInput } from "@/core/forms/input-masks";
import { usuarioQueryKeys } from "@/modules/admin/usuarios/usuarios.queries";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { mapaUsuariosQueryKeys } from "@/modules/mapa-usuarios/mapa-usuarios.queries";
import type { PerfilUpdateResult, PerfilView } from "../perfil.service";

function EditarPerfilForm({
  onClose,
  onSavingChange,
}: {
  onClose: () => void;
  onSavingChange: (saving: boolean) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [versao, setVersao] = useState<number>(1);
  const [podeAlterarSenha, setPodeAlterarSenha] = useState(false);
  const [perfilId, setPerfilId] = useState("");
  const [exibirFoto, setExibirFoto] = useState(false);
  const [temVinculo, setTemVinculo] = useState(false);
  const [senhaInfo, setSenhaInfo] = useState("");
  const [senhaPendente, setSenhaPendente] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const response = await fetchWithAccessContext("/api/perfil", {
          cache: "no-store",
        });
        const body = (await response.json()) as
          PerfilView | { mensagem?: string };
        if (cancelled) return;
        if (!response.ok) {
          setError(
            ("mensagem" in body && body.mensagem) ||
              "Não foi possível carregar os dados do perfil.",
          );
          return;
        }
        const perfil = body as PerfilView;
        setVersao(perfil.versao);
        setPodeAlterarSenha(perfil.podeAlterarSenha);
        setPerfilId(perfil.id);
        setTemVinculo(perfil.temVinculo);
        setExibirFoto(perfil.exibirFoto);
        setNome(perfil.nome);
        setEmail(perfil.email);
        setTelefone(
          perfil.telefoneFuncional
            ? formatMaskedInput("celular", perfil.telefoneFuncional)
            : "",
        );
      } catch {
        if (!cancelled) {
          setError("Não foi possível carregar os dados do perfil.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  async function senha(enviar: boolean) {
    if (enviar && (!senhaAtual || !senhaNova)) {
      setSenhaInfo("Preencha a senha atual e a nova.");
      return;
    }
    setSaving(true);
    onSavingChange(true);
    try {
      const res = await fetchWithAccessContext(
        "/api/perfil/senha",
        enviar
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                operacaoId: crypto.randomUUID(),
                senhaAtual,
                senhaNova,
              }),
            }
          : { cache: "no-store" },
      );
      const { estado, mensagem } = await res.json();
      const mensagens: Record<string, string> = {
        ENVIANDO: "Troca em andamento. Consulte novamente em dois minutos.",
        CONFLITO:
          "Existe outra troca em andamento. Consulte o estado da senha.",
        INCERTA:
          "Resultado incerto. Evite repetir a troca e procure o administrador para recuperar o acesso.",
        SUPERADA:
          "Uma recuperação de acesso posterior substituiu esta tentativa.",
        CONCLUIDA: "Senha alterada com sucesso.",
        RECUSADA: "Troca recusada. Confira a nova senha.",
        REGISTRO_PENDENTE: "Senha alterada. Registro pendente de conferência.",
      };
      setSenhaPendente(
        ["ENVIANDO", "CONFLITO", "INCERTA", "REGISTRO_PENDENTE"].includes(
          estado,
        ) || res.status >= 500,
      );
      setSenhaInfo(
        mensagens[estado] ??
          (res.ok
            ? "Nenhuma troca registrada."
            : res.status >= 500
              ? "Consulte a situação da senha antes de repetir."
              : (mensagem ?? "Não foi possível validar a troca.")),
      );
    } catch {
      setSenhaPendente(true);
      setSenhaInfo(
        "Resposta indisponível. Consulte a situação da senha antes de repetir.",
      );
    } finally {
      setSenhaAtual("");
      setSenhaNova("");
      setSaving(false);
      onSavingChange(false);
    }
  }
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const trimmedName = nome.trim();
    if (!trimmedName) {
      setError("Informe seu nome.");
      return;
    }

    setSaving(true);
    onSavingChange(true);
    try {
      const response = await fetchWithAccessContext("/api/perfil", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          versao,
          nome: trimmedName,
          telefoneFuncional: telefone.trim() || null,
          exibirFoto,
        }),
      });

      const body = (await response.json()) as
        PerfilUpdateResult | { mensagem?: string };
      if (!response.ok) {
        setError(
          ("mensagem" in body && body.mensagem) ||
            "Não foi possível salvar as alterações.",
        );
        return;
      }

      const updated = body as PerfilUpdateResult;
      setVersao(updated.versao);
      setPodeAlterarSenha(updated.podeAlterarSenha);
      setExibirFoto(updated.exibirFoto);
      setTemVinculo(updated.temVinculo);
      setNome(updated.nome);
      setTelefone(
        updated.telefoneFuncional
          ? formatMaskedInput("celular", updated.telefoneFuncional)
          : "",
      );
      setSuccess("Dados do perfil atualizados com sucesso.");
      router.refresh?.();
      void queryClient.invalidateQueries({
        queryKey: mapaUsuariosQueryKeys.all,
      });
      void queryClient.invalidateQueries({
        queryKey: usuarioQueryKeys.all,
      });
    } catch {
      setError("Não foi possível salvar as alterações.");
    } finally {
      setSaving(false);
      onSavingChange(false);
    }
  }

  return (
    <form
      onKeyDown={(e) => {
        if (
          e.key === "Enter" &&
          e.target instanceof HTMLInputElement &&
          e.target.type === "password"
        )
          e.preventDefault();
      }}
      onSubmit={handleSubmit}
      noValidate
      className="space-y-4 overflow-y-auto p-5 sm:p-7"
    >
      {loading ? (
        <div aria-label="Carregando dados do perfil" className="space-y-3 py-4">
          <div className="h-14 animate-pulse rounded-xl bg-surface-strong" />
          <div className="h-11 animate-pulse rounded-xl bg-surface-strong" />
          <div className="h-11 animate-pulse rounded-xl bg-surface-strong" />
        </div>
      ) : (
        <>
          <div className="flex items-center gap-4">
            <UsuarioAvatar
              fotoId={exibirFoto ? perfilId : null}
              nome={nome}
              size="lg"
            />
            <div>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={exibirFoto}
                  disabled={!temVinculo || saving}
                  onChange={(e) => setExibirFoto(e.target.checked)}
                />
                Exibir minha foto do RH
              </label>
              <p className="text-xs text-muted">
                {temVinculo
                  ? "Se a foto estiver indisponível, usaremos suas iniciais."
                  : "A foto exige vínculo com um funcionário do RH."}
              </p>
            </div>
          </div>
          <div className="space-y-2">
            <label
              htmlFor="perfil-nome"
              className="block text-sm font-semibold text-secondary"
            >
              Nome
            </label>
            <Input
              id="perfil-nome"
              name="nome"
              type="text"
              autoComplete="name"
              required
              maxLength={200}
              value={nome}
              onChange={(event) => setNome(event.currentTarget.value)}
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="perfil-email"
              className="block text-sm font-semibold text-secondary"
            >
              E-mail
            </label>
            <Input
              id="perfil-email"
              name="email"
              type="email"
              value={email}
              disabled
              readOnly
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="perfil-telefone"
              className="block text-sm font-semibold text-secondary"
            >
              Telefone
            </label>
            <Input
              id="perfil-telefone"
              name="telefoneFuncional"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={15}
              placeholder="(00) 00000-0000"
              value={telefone}
              onChange={(event) =>
                setTelefone(
                  formatMaskedInput("celular", event.currentTarget.value),
                )
              }
            />
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <label
              htmlFor="perfil-senha-atual"
              className="block text-sm font-semibold text-secondary"
            >
              Senha atual
            </label>
            <Input
              id="perfil-senha-atual"
              name="senhaAtual"
              type="password"
              autoComplete="current-password"
              disabled={!podeAlterarSenha || saving || senhaPendente}
              value={senhaAtual}
              onChange={(event) => setSenhaAtual(event.currentTarget.value)}
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="perfil-senha-nova"
              className="block text-sm font-semibold text-secondary"
            >
              Senha nova
            </label>
            <Input
              id="perfil-senha-nova"
              name="senhaNova"
              type="password"
              autoComplete="new-password"
              disabled={!podeAlterarSenha || saving || senhaPendente}
              value={senhaNova}
              onChange={(event) => setSenhaNova(event.currentTarget.value)}
            />
            {podeAlterarSenha && (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={saving || senhaPendente}
                  onClick={() => void senha(true)}
                >
                  Alterar senha
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => void senha(false)}
                >
                  Consultar última troca
                </Button>
              </div>
            )}
            {senhaInfo && (
              <p role="status" className="text-sm">
                {senhaInfo}
              </p>
            )}
            {!podeAlterarSenha ? (
              <p className="text-xs text-muted">
                Alteração de senha indisponível durante incorporação.
              </p>
            ) : null}
          </div>
        </>
      )}

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/35 bg-danger-soft px-4 py-3 text-sm text-danger-foreground"
        >
          {error}
        </p>
      ) : null}

      {success ? (
        <p
          role="status"
          className="rounded-xl border border-success/35 bg-success-soft px-4 py-3 text-sm font-medium text-success-foreground"
        >
          {success}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={saving}
        >
          Fechar
        </Button>
        <Button type="submit" disabled={loading || saving || !perfilId}>
          {saving ? "Salvando..." : "Salvar perfil"}
        </Button>
      </div>
    </form>
  );
}

export function EditarPerfilDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [saving, setSaving] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (saving) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <div>
            <DialogTitle>Editar perfil</DialogTitle>
            <DialogDescription>
              Atualize sua foto, nome, telefone e senha de acesso.
            </DialogDescription>
          </div>
        </DialogHeader>

        {open ? (
          <EditarPerfilForm
            onClose={() => onOpenChange(false)}
            onSavingChange={setSaving}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
