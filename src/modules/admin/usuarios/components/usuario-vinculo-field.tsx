"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { LoadingLabel } from "@/components/ui/loading-indicator";
import { withCorrelationId } from "@/core/http/correlation-message";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { mapaUsuariosQueryKeys } from "@/modules/mapa-usuarios/mapa-usuarios.queries";
import { usuarioQueryKeys, type UsuarioDetailData } from "../usuarios.queries";

export type FuncionarioOpcao = {
  id: string;
  nome: string;
  disponivel: boolean;
};
export function UsuarioVinculoField({
  user,
  versao,
  funcionarios,
}: {
  user: Pick<UsuarioDetailData, "id" | "email" | "funcionario">;
  versao: number;
  funcionarios: FuncionarioOpcao[];
}) {
  const client = useQueryClient();
  const [mode, setMode] = useState<"select" | "remove" | null>(null);
  const [selection, select] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const current = user.funcionario;
  const remove = mode === "remove";
  const available =
    mode === "select"
      ? funcionarios.filter((f) => f.disponivel && f.id !== current?.id)
      : [];
  const next = available.find((f) => f.id === selection);
  async function save() {
    if (pending || (!remove && !next)) return;
    setPending(true);
    setError("");
    try {
      const response = await fetchWithAccessContext(
        `/api/administracao/usuarios/${user.id}/funcionario`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            versao,
            funcionarioId: remove ? null : next?.id,
          }),
        },
      );
      if (!response.ok) {
        const result = await response.json();
        setError(
          withCorrelationId(
            result.mensagem || "Não foi possível salvar o vínculo.",
            result.correlationId,
          ),
        );
        return;
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: usuarioQueryKeys.all }),
        client.invalidateQueries({ queryKey: mapaUsuariosQueryKeys.all }),
      ]);
      setMode(null);
    } catch {
      setError(
        "Não foi possível confirmar a alteração. Reabra os detalhes para conferir.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-2">
      <p>{current?.nome ?? "Não vinculado"}</p>
      {!mode ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setMode("select")}>
            {current ? "Alterar vínculo" : "Vincular funcionário"}
          </Button>
          {current && (
            <Button
              variant="ghost"
              className="text-danger-foreground"
              onClick={() => setMode("remove")}
            >
              Desvincular funcionário
            </Button>
          )}
        </div>
      ) : (
        <fieldset disabled={pending} className="min-w-0 space-y-3">
          {remove ? (
            <p>
              Desvincular <strong>{current?.nome}</strong> de {user.email}? Os
              dois cadastros e os perfis serão mantidos.
            </p>
          ) : (
            <>
              <Combobox
                name="funcionarioId"
                ariaLabel="Funcionário do RH"
                placeholder="Selecione um funcionário"
                searchPlaceholder="Buscar por nome"
                emptyMessage="Nenhum funcionário disponível."
                options={available.map((f) => ({ value: f.id, label: f.nome }))}
                onChange={select}
              />
              {next && (
                <p>
                  Vincular <strong>{next.nome}</strong> a {user.email}
                  {current ? " no lugar de " + current.nome : ""}?
                </p>
              )}
            </>
          )}
          <p className="text-xs text-muted">
            Após a alteração, o usuário pode precisar entrar novamente.
          </p>
          {error && (
            <p role="alert" className="text-sm text-danger-foreground">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button disabled={!remove && !next} onClick={() => void save()}>
              {pending ? (
                <LoadingLabel>Salvando...</LoadingLabel>
              ) : remove ? (
                "Confirmar desvinculação"
              ) : (
                "Confirmar vínculo"
              )}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setMode(null);
                select("");
                setError("");
              }}
            >
              Cancelar
            </Button>
          </div>
        </fieldset>
      )}
    </div>
  );
}
