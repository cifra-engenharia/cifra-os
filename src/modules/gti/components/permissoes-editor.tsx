"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { PerfilService } from "@/modules/admin/perfis/perfis.service";

type Data = Awaited<ReturnType<PerfilService["permissions"]>>;
type Preview = Awaited<ReturnType<PerfilService["previewPermissions"]>>;
const button =
  "min-h-11 cursor-pointer rounded-xl border border-border px-5 py-2 text-sm font-semibold hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus/35 disabled:cursor-not-allowed disabled:opacity-50";
const primary = `${button} bg-accent text-accent-contrast hover:opacity-90`;
const names: Record<string, string> = {
  admin: "Administração",
  administracao: "Administração",
  portais: "Portais",
  acessos: "Acessos",
  rh: "RH/DP",
  licitacoes: "Licitações",
  auditoria: "Auditoria",
  perfis: "Perfis",
  usuarios: "Usuários",
  configuracoes: "Configurações",
  pendencias: "Pendências",
  funcionarios: "Funcionários",
  clientes: "Clientes",
  contratos: "Contratos",
  cargos: "Cargos",
  secrets: "Secrets",
  dashboard: "Dashboard",
};
const label = (key: string) =>
  names[key] ?? key.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

export function PermissoesEditor({
  perfil,
  request,
  onClose,
  onSaved,
}: {
  perfil: { id: string; nome: string };
  request: (path: string, method?: string, body?: unknown) => Promise<unknown>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    request(`/${perfil.id}/permissoes`)
      .then((result) => {
        if (!active) return;
        const loaded = result as Data;
        setData(loaded);
        setSelected(loaded.codigos);
      })
      .catch((err: unknown) => {
        if (active)
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar as permissões.",
          );
      })
      .finally(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, [perfil.id, request, reload]);

  async function submit() {
    if (!data || pending) return;
    setPending(true);
    setError("");
    try {
      if (preview) {
        await request(`/${perfil.id}/permissoes`, "PATCH", {
          codigos: preview.codigos,
          versao: preview.perfil.versao,
          confirmado: true,
          impacto: preview.impacto,
        });
        onSaved();
      } else {
        setPreview(
          (await request(`/${perfil.id}/permissoes/impacto`, "POST", {
            codigos: selected,
            versao: data.perfil.versao,
          })) as Preview,
        );
      }
    } catch (err) {
      setPreview(null);
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível alterar as permissões.",
      );
    } finally {
      setPending(false);
    }
  }
  const groups = new Map<string, Map<string, Data["catalogo"]>>();
  for (const item of data?.catalogo ?? []) {
    const [module, feature, action] = item.codigo.split(".");
    // Older audit codes have two segments; they remain unchanged in the catalog.
    const group = action ? feature : "auditoria";
    if (!groups.has(module)) groups.set(module, new Map());
    const features = groups.get(module)!;
    if (!features.has(group)) features.set(group, []);
    features.get(group)!.push(item);
  }
  const changed =
    data &&
    (selected.length !== data.codigos.length ||
      selected.some((code) => !data.codigos.includes(code)));
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <div className="min-w-0 space-y-1">
            <DialogTitle className="break-words">
              Permissões de {perfil.nome}
            </DialogTitle>
            <DialogDescription>
              {preview
                ? "Confira as alterações e os usuários afetados antes de confirmar."
                : "Selecione as ações permitidas por módulo e funcionalidade."}
            </DialogDescription>
          </div>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="min-h-0 space-y-5 overflow-y-auto p-5 sm:p-7">
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {pending && (
              <p role="status">
                {data ? "Processando permissões…" : "Carregando permissões…"}
              </p>
            )}
            {data && !data.perfil.ativo && (
              <p className="text-sm text-muted">
                Perfil inativo: as permissões serão concedidas somente após sua
                reativação.
              </p>
            )}
            {!preview &&
              [...groups].map(([module, features]) => (
                <section
                  key={module}
                  aria-label={label(module)}
                  className="space-y-4"
                >
                  <h2 className="text-lg font-semibold">{label(module)}</h2>
                  {[...features].map(([feature, items]) => (
                    <fieldset
                      key={feature}
                      disabled={pending}
                      className="space-y-1"
                    >
                      <legend className="mb-1 font-medium">
                        {label(feature)}
                      </legend>
                      {items.map((item) => (
                        <label
                          key={item.codigo}
                          className="flex min-h-12 cursor-pointer items-start gap-3 py-2 text-sm"
                        >
                          <input
                            type="checkbox"
                            name="permissoes"
                            value={item.codigo}
                            checked={selected.includes(item.codigo)}
                            className="mt-1 size-4 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                            onChange={(event) =>
                              setSelected((current) =>
                                event.target.checked
                                  ? [...current, item.codigo]
                                  : current.filter(
                                      (code) => code !== item.codigo,
                                    ),
                              )
                            }
                          />
                          <span className="min-w-0 break-words">
                            {item.descricao ??
                              label(item.codigo.split(".").at(-1)!)}
                            <span className="block break-all text-xs text-muted">
                              {item.codigo}
                            </span>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  ))}
                </section>
              ))}
            {data && !data.catalogo.length && (
              <p className="text-sm text-muted">
                Nenhuma permissão disponível no catálogo.
              </p>
            )}
            {preview && (
              <>
                <div className="space-y-2 break-words text-sm">
                  <p>
                    Adicionar: {preview.adicionadas.join(", ") || "Nenhuma"}
                  </p>
                  <p>Remover: {preview.removidas.join(", ") || "Nenhuma"}</p>
                  <p>{preview.usuarios.length} usuários associados.</p>
                </div>
                {!preview.usuarios.length && (
                  <p className="text-sm text-muted">
                    Não há usuários associados a este perfil.
                  </p>
                )}
                <ul className="space-y-4 text-sm">
                  {preview.usuarios.map((user) => (
                    <li
                      key={user.id}
                      className="space-y-1 break-words border-b border-border pb-4 last:border-0"
                    >
                      <strong>{user.email}</strong>
                      {user.tipoUsuario === "ADMIN" ? (
                        <p>Admin: acesso independente de perfis.</p>
                      ) : user.status !== "ATIVO" ? (
                        <p>
                          Usuário sem acesso operacional. Seu status será
                          preservado.
                        </p>
                      ) : (
                        <>
                          <p>
                            Receberá:{" "}
                            {user.concedidas.join(", ") ||
                              "Nenhuma nova permissão efetiva"}
                          </p>
                          <p>
                            Perderá:{" "}
                            {user.perdidas.join(", ") ||
                              "Nenhuma permissão efetiva"}
                          </p>
                          {!!user.mantidasPorOutroPerfil.length && (
                            <p>
                              Mantidas por outro perfil:{" "}
                              {user.mantidasPorOutroPerfil.join(", ")}
                            </p>
                          )}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border p-5 sm:px-7">
            <button
              type="button"
              className={button}
              disabled={pending}
              onClick={onClose}
            >
              Cancelar
            </button>
            {preview && (
              <button
                type="button"
                className={button}
                disabled={pending}
                onClick={() => setPreview(null)}
              >
                Voltar à seleção
              </button>
            )}
            {error && (
              <button
                type="button"
                className={button}
                disabled={pending}
                onClick={() => {
                  setData(null);
                  setPreview(null);
                  setPending(true);
                  setError("");
                  setReload((value) => value + 1);
                }}
              >
                Recarregar permissões
              </button>
            )}
            <button
              type="submit"
              className={primary}
              disabled={pending || !changed}
            >
              {preview ? "Confirmar permissões" : "Conferir impacto"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
