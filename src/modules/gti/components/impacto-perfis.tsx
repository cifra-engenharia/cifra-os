import { useState } from "react";
import {
  IconCalendar,
  IconCircleMinus,
  IconCirclePlus,
  IconFiles,
  IconHistory,
  IconLayoutGrid,
  IconMapPin,
  IconUsers,
  IconUsersGroup,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import type { UsuarioPerfisService } from "@/modules/admin/usuarios/usuario-perfis.service";

export type Preview = Awaited<ReturnType<UsuarioPerfisService["preview"]>>;

const areas: Record<string, [string, typeof IconUsers]> = {
  admin: ["Administração", IconUsers],
  licitacoes: ["Licitações", IconFiles],
  portais: ["Portais", IconLayoutGrid],
  enderecos: ["Endereços", IconMapPin],
  auditoria: ["Auditoria", IconHistory],
  rh: ["RH/DP", IconUsersGroup],
  calendario: ["Calendário", IconCalendar],
};
const grupos: Record<string, string> = {
  administracao: "Administração",
  acessos: "Acessos",
  usuarios: "Usuários",
  configuracoes: "Configurações",
  pendencias: "Pendências",
  funcionarios: "Funcionários",
  notificacoes: "Notificações",
  secrets: "Segredos",
  dashboard: "Painel administrativo",
};
function nome(chave: string) {
  return (
    grupos[chave] ??
    chave.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase())
  );
}
const descricoes: Record<string, string> = {
  "portais.acessos.gerenciar": "Gerenciar acessos aos portais",
  "admin.usuarios.gerenciar_perfis": "Gerenciar perfis dos usuários",
  "admin.usuarios.redefinir_senha": "Redefinir senhas de usuários regulares",
  "admin.usuarios.redefinir_senha_admin": "Redefinir a senha do Admin",
  "admin.perfis.gerenciar_permissoes": "Gerenciar permissões dos perfis",
  "admin.configuracoes.seguranca": "Gerenciar configurações de segurança",
  "auditoria.visualizar_licitacoes":
    "Visualizar e exportar auditoria de Licitações",
  "auditoria.visualizar_rh": "Visualizar e exportar auditoria de RH",
  "licitacoes.contratos.editar_valor": "Editar valor dos contratos",
  "licitacoes.contratos.visualizar_valores": "Visualizar valores dos contratos",
  "rh.funcionarios.visualizar": "Visualizar funcionários e CPF completo",
  "rh.funcionarios.importar": "Importar funcionários por CSV",
};
function descricao(codigo: string) {
  if (descricoes[codigo]) return descricoes[codigo];
  const [area, grupo, acao] = codigo.split(".");
  if (!acao) return nome(grupo ?? area);
  const alvo =
    grupo === "administracao" ? (areas[area]?.[0] ?? area) : nome(grupo);
  const objeto = alvo.toLowerCase();
  if (acao === "alterar_status") return "Alterar o status de " + objeto;
  if (grupo === "eventos" && acao.includes("_")) {
    const [verbo, autor] = acao.split("_");
    if (autor === "proprios") return nome(verbo) + " eventos próprios";
    if (autor === "terceiros") return nome(verbo) + " eventos de terceiros";
  }
  return nome(acao) + " " + objeto;
}

function quantidade(total: number) {
  return total + (total === 1 ? " permissão" : " permissões");
}

export function ImpactoPerfis({ preview }: { preview: Preview }) {
  const [selecionada, selecionar] = useState("");
  const [codigos, mostrar] = useState(false);
  const { concedidas, perdidas, adicionados, removidos } = preview;
  const itens = [
    ...concedidas.map((codigo) => ({ codigo, ganho: true })),
    ...perdidas.map((codigo) => ({ codigo, ganho: false })),
  ];
  const porArea = Map.groupBy(itens, (item) => item.codigo.split(".")[0]);
  const lista = [...porArea].sort((a, b) => b[1].length - a[1].length);
  const atual = selecionada || lista[0]?.[0];
  const porGrupo = Map.groupBy(porArea.get(atual) ?? [], ({ codigo }) => {
    const [, grupo, acao] = codigo.split(".");
    return acao ? grupo : "Consultas";
  });
  const admin = preview.usuario.tipoUsuario === "ADMIN";
  return (
    <>
      <div className="space-y-1 px-5 py-5 sm:px-7">
        {!admin && (
          <p className="text-lg font-semibold">
            {itens.length === 0 ? (
              "As permissões do usuário não mudarão."
            ) : (
              <>
                O usuário{" "}
                {concedidas.length > 0 && (
                  <>
                    ganhará{" "}
                    <span className="text-success-foreground">
                      {quantidade(concedidas.length)}
                    </span>
                  </>
                )}
                {concedidas.length > 0 && perdidas.length > 0 && " e "}
                {perdidas.length > 0 && (
                  <>
                    perderá{" "}
                    <span className="text-danger-foreground">
                      {quantidade(perdidas.length)}
                    </span>
                  </>
                )}
              </>
            )}
          </p>
        )}
        {adicionados.length + removidos.length > 1 ? (
          <div className="text-sm text-secondary [overflow-wrap:anywhere]">
            {adicionados.length > 0 && (
              <p>Adicionar: {adicionados.join(", ")}</p>
            )}
            {removidos.length > 0 && <p>Remover: {removidos.join(", ")}</p>}
          </div>
        ) : (
          !admin &&
          itens.length > 0 && (
            <p className="text-sm text-muted">
              {adicionados.length
                ? "Nenhum perfil ou permissão será removido."
                : "Nenhum perfil ou permissão será adicionado."}
            </p>
          )
        )}
      </div>
      {!admin && itens.length > 0 && (
        <div className="grid border-t border-border md:grid-cols-[14rem_minmax(0,1fr)]">
          <div className="px-5 pt-4 md:hidden">
            <Select value={atual} onValueChange={selecionar}>
              <SelectTrigger aria-label="Área de permissões">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {lista.map(([area, itens]) => (
                  <SelectItem key={area} value={area}>
                    {areas[area]?.[0] ?? nome(area)} ({itens.length})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="hidden flex-col gap-1 border-r border-border bg-background/50 px-3 py-4 md:flex">
            {lista.map(([area, permissoes]) => {
              const [titulo, Icon] = areas[area] ?? [
                nome(area),
                IconLayoutGrid,
              ];
              return (
                <Button
                  key={area}
                  variant="ghost"
                  aria-pressed={area === atual}
                  className="shrink-0 justify-start! whitespace-nowrap px-3! aria-pressed:bg-accent-soft aria-pressed:text-accent-foreground"
                  onClick={() => selecionar(area)}
                >
                  <Icon size={18} aria-hidden />
                  {titulo}
                  <span className="ml-auto pl-1">{permissoes.length}</span>
                </Button>
              );
            })}
          </div>
          <div
            key={atual}
            className="min-w-0 space-y-5 p-5 md:max-h-[40dvh] md:min-h-72 md:overflow-y-auto md:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-semibold">
                {areas[atual]?.[0] ?? nome(atual)}
              </h3>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-secondary">
                <Checkbox checked={codigos} onCheckedChange={mostrar} />
                Mostrar códigos
              </label>
            </div>
            {[...porGrupo].map(([grupo, linhas]) => (
              <div key={grupo} className="space-y-3 text-sm">
                <h4 className="font-semibold text-muted">{nome(grupo)}</h4>
                <ul className="space-y-3">
                  {linhas.map(({ codigo, ganho }) => (
                    <li key={codigo} className="flex items-start gap-2.5">
                      {ganho ? (
                        <IconCirclePlus
                          aria-hidden
                          size={19}
                          className="shrink-0 text-success-foreground"
                        />
                      ) : (
                        <IconCircleMinus
                          aria-hidden
                          size={19}
                          className="shrink-0 text-danger-foreground"
                        />
                      )}
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="sr-only">
                          {ganho ? "Concedida" : "Perdida"}
                        </span>
                        <span>{descricao(codigo)}</span>
                        {codigos && (
                          <code className="mt-1 block text-xs text-muted">
                            {codigo}
                          </code>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
