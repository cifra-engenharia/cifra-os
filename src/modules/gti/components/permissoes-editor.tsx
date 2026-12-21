"use client";

import { LoadingIndicator } from "@/components/ui/loading-indicator";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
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
const names: Record<string, string> = {
  admin: "Administração",
  calendario: "Calendário",
  eventos: "Eventos",
  setores: "Setores",
  gti: "GTI",
  portais: "Portais",
  enderecos: "Endereços",
  rh: "RH/DP",
  licitacoes: "Licitações",
  auditoria: "Auditoria",
  perfis: "Perfis e Permissões",
  usuarios: "Usuários",
  configuracoes: "Configurações",
  pendencias: "Pendências",
  funcionarios: "Funcionários",
  clientes: "Clientes",
  contratos: "Contratos",
  cargos: "Cargos",
  secrets: "Secrets",
  dashboard: "Dashboard",
  notificacoes: "Notificações",
  recuperar_admin: "Recuperar Admin",
};
const label = (key: string) =>
  names[key] ?? key.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

const moduleOrder = ["gti", "licitacoes", "rh", "admin", "calendario"];
const gtiFeatureOrder = ["portais","enderecos", "perfis", "usuarios"];

function orderOf(key: string, keys: string[]) {
  const rank = keys.indexOf(key);
  return rank === -1 ? keys.length : rank;
}

function areaDaPermissao(codigo: string) {
  const [module, feature, action] = codigo.split(".");
  if (module === "portais") return ["gti", "portais"];
  if (module === "enderecos") return ["gti", "enderecos"];
  if (codigo === "admin.usuarios.redefinir_senha_admin")
    return ["admin", "recuperar_admin"];
  if (module === "admin" && (feature === "perfis" || feature === "usuarios"))
    return ["gti", feature];
  if (codigo === "auditoria.visualizar_licitacoes")
    return ["licitacoes", "auditoria"];
  if (codigo === "auditoria.visualizar_rh") return ["rh", "auditoria"];
  return [module, action ? feature : "auditoria"];
}

export function PermissoesEditor({
  perfil,
  request,
  finalFocus,
  onClose,
  onSaved,
}: {
  perfil: { id: string; nome: string };
  request: (path: string, method?: string, body?: unknown) => Promise<unknown>;
  finalFocus?: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const sectionId = useId();
  const [data, setData] = useState<Data | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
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
  useEffect(() => {
    if (preview || error) feedback.current?.focus();
  }, [preview, error]);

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
    const [module, group] = areaDaPermissao(item.codigo);
    if (!groups.has(module)) groups.set(module, new Map());
    const features = groups.get(module)!;
    if (!features.has(group)) features.set(group, []);
    features.get(group)!.push(item);
  }
  const selectedCodes = new Set(selected);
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
      <DialogContent initialFocus={title} finalFocus={finalFocus}>
        <DialogHeader>
          <div className="min-w-0 space-y-1">
            <DialogTitle ref={title} tabIndex={-1} className="break-words">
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
              <p
                ref={feedback}
                tabIndex={-1}
                role="alert"
                className="text-sm text-danger-foreground"
              >
                {error}
              </p>
            )}
            {pending && (
              <LoadingIndicator label={data ? "Processando permissões…" : "Carregando permissões…"} />
            )}
            {data && !data.perfil.ativo && (
              <p className="text-sm text-muted">
                Perfil inativo: as permissões serão concedidas somente após sua
                reativação.
              </p>
            )}
            {!preview &&
              [...groups]
                .sort(
                  ([a], [b]) =>
                    orderOf(a, moduleOrder) - orderOf(b, moduleOrder),
                )
                .map(([module, features]) => {
                  const titleId = `${sectionId}-${module}-titulo`;
                  const countId = `${sectionId}-${module}-selecionadas`;
                  const orderedFeatures = [...features];
                  if (module === "gti") {
                    orderedFeatures.sort(
                      ([a], [b]) =>
                        orderOf(a, gtiFeatureOrder) -
                        orderOf(b, gtiFeatureOrder),
                    );
                  }
                  const moduleCodes = new Set(
                    orderedFeatures.flatMap(([, items]) =>
                      items.map(({ codigo }) => codigo),
                    ),
                  );
                  const count = [...moduleCodes].filter((code) =>
                    selectedCodes.has(code),
                  ).length;
                  return (
                    <section
                      key={module}
                      aria-labelledby={titleId}
                      className="space-y-4 border-t border-border pt-5 first:border-t-0 first:pt-0"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <h3
                          id={titleId}
                          className="min-w-0 break-words text-lg font-semibold"
                        >
                          {label(module)}
                        </h3>
                        <div className="flex shrink-0 items-center gap-2.5">
                          <span
                            id={countId}
                            className="text-xs text-muted tabular-nums"
                          >
                            {count} de {moduleCodes.size} selecionadas
                          </span>
                          <Switch
                            aria-label={`Todas as permissões de ${label(module)}`}
                            aria-describedby={countId}
                            checked={count === moduleCodes.size}
                            disabled={pending}
                            onCheckedChange={(checked) =>
                              setSelected((current) =>
                                checked
                                  ? [...new Set([...current, ...moduleCodes])]
                                  : current.filter(
                                      (code) => !moduleCodes.has(code),
                                    ),
                              )
                            }
                          />
                        </div>
                      </div>
                      {orderedFeatures.map(([feature, items]) => (
                        <fieldset
                          key={feature}
                          disabled={pending}
                          className="space-y-1"
                        >
                          <legend className="mb-1 font-medium">
                            {label(feature)}
                          </legend>
                          {items.map((item) => (
                            <div
                              key={item.codigo}
                              className="flex items-start gap-3 text-sm"
                            >
                              <Checkbox
                                id={`permissao-${item.id}`}
                                aria-labelledby={`permissao-label-${item.id}`}
                                name="permissoes"
                                value={item.codigo}
                                checked={selectedCodes.has(item.codigo)}
                                disabled={pending}
                                className="mt-2"
                                onCheckedChange={(checked) =>
                                  setSelected((current) =>
                                    checked
                                      ? [...current, item.codigo]
                                      : current.filter(
                                          (code) => code !== item.codigo,
                                        ),
                                  )
                                }
                              />
                              <label
                                id={`permissao-label-${item.id}`}
                                htmlFor={`permissao-${item.id}`}
                                className={`min-h-12 min-w-0 flex-1 break-words py-2 ${pending ? "cursor-not-allowed" : "cursor-pointer"}`}
                              >
                                {item.descricao ??
                                  label(item.codigo.split(".").at(-1)!)}
                                <span className="block break-all text-xs text-muted">
                                  {item.codigo}
                                </span>
                              </label>
                            </div>
                          ))}
                        </fieldset>
                      ))}
                    </section>
                  );
                })}
            {data && !data.catalogo.length && (
              <p className="text-sm text-muted">
                Nenhuma permissão disponível no catálogo.
              </p>
            )}
            {preview && (
              <>
                <div className="space-y-2 break-words text-sm">
                  <p ref={feedback} tabIndex={-1}>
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
            <Button variant="outline" disabled={pending} onClick={onClose}>
              Cancelar
            </Button>
            {preview && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setPreview(null);
                  title.current?.focus();
                }}
              >
                Voltar à seleção
              </Button>
            )}
            {error && (
              <Button
                variant="outline"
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
              </Button>
            )}
            <Button type="submit" disabled={pending || !changed}>
              {preview ? "Confirmar permissões" : "Conferir impacto"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
