"use client";

import { LoadingLabel } from "@/components/ui/loading-indicator";
import { estadosLotacao } from "@/core/lotacao/estados";
import { fetchWithAccessContext } from "@/modules/auth/incorporacao/fetch-with-access-context";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { IconArrowLeft, IconHistory, IconPlus } from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import styles from "./portal-editor.module.css";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button, buttonClassName } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectItem,
  SelectContent,
} from "@/components/ui/select";
import { portalRascunhoSchema } from "../portal-rascunho";
import type { PortalDetalhe } from "../portais.repository";
import {
  PortalResponsavel,
  RESPONSAVEL_NAO_CONSTA,
} from "./portal-responsavel";

type Linha = { chave: string; item?: PortalDetalhe["itens"][number] };
function Campo({
  nome,
  label,
  valor,
  limite,
  obrigatorio,
  paraPublicar,
}: {
  nome: string;
  label: string;
  valor?: string | null;
  limite?: number;
  obrigatorio?: boolean;
  paraPublicar?: boolean;
}) {
  return (
    <label className={styles.field}>
      <span>
        {label}
        {paraPublicar ? (
          <>
            <span aria-hidden="true"> *</span> para publicar
          </>
        ) : (
          obrigatorio && <span aria-hidden="true"> *</span>
        )}
      </span>
      <Input
        name={nome}
        defaultValue={valor ?? ""}
        maxLength={limite}
        required={obrigatorio}
      />
    </label>
  );
}
type EditorProps = {
  portal?: PortalDetalhe;
  leitura?: boolean;
  podeConsultar?: boolean;
  podeAlterarStatus?: boolean;
};
type Confirmacao = {
  versao: number;
  acao: "salvar" | "situacao";
};
type Falha = { acao: Confirmacao["acao"]; mensagem: string };

const rotulos: Record<string, string> = {
  nome: "Nome do portal",
  tipo: "Tipo de portal",
  imagem: "Endereço da imagem",
  descricaoCurta: "Descrição curta",
  descricaoCompleta: "Descrição completa",
  responsavelId: "Responsável",
  responsavelEmail: "E-mail do responsável",
  locais: "Locais de exibição",
  itens: "Itens de acesso",
};
const rotulosItem: Record<string, string> = {
  nome: "Nome do item",
  urlAcesso: "Endereço de acesso",
  urlBase: "Endereço da base",
  horario: "Horário de atualização",
  descricao: "Descrição do item",
  responsavelId: "Responsável",
};
export function PortalEditor(props: EditorProps) {
  const [confirmacao, confirmar] = useState<Confirmacao>();
  return (
    <Formulario
      key={props.portal?.versao ?? "novo"}
      {...props}
      confirmacao={
        confirmacao?.versao === props.portal?.versao ? confirmacao : undefined
      }
      confirmar={confirmar}
    />
  );
}
function Formulario({
  portal,
  leitura = false,
  podeConsultar = true,
  podeAlterarStatus = false,
  confirmacao,
  confirmar,
}: EditorProps & {
  confirmacao?: Confirmacao;
  confirmar: (valor: Confirmacao) => void;
}) {
  const router = useRouter();
  const [tipo, setTipo] = useState<string>(portal?.tipo ?? "LINKS_FORMULARIOS");
  const [linhas, definir] = useState<Linha[]>(
    () => portal?.itens.map((item) => ({ chave: item.id, item })) ?? [],
  );
  const [falha, informarFalha] = useState<Falha>();
  const [operacao, aguardar] = useState<Confirmacao["acao"] | null>(null);
  const salvando = operacao !== null;
  const [dialogoAberto, abrirDialogo] = useState(false);
  const painel = useRef<HTMLElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const cancelarSituacao = useRef<HTMLButtonElement>(null);
  const botaoSituacao = useRef<HTMLButtonElement>(null);
  const itens = useRef<HTMLElement>(null);
  const adicionarItem = useRef<HTMLButtonElement>(null);
  const focoItem = useRef<{
    chave?: string;
    controle?: "subir" | "descer";
  } | null>(null);
  useEffect(() => {
    if (confirmacao)
      painel.current
        ?.querySelector<HTMLButtonElement>(
          `button[data-acao="${confirmacao.acao}"]`,
        )
        ?.focus();
  }, [confirmacao]);
  useEffect(() => {
    if (falha) feedback.current?.focus();
  }, [falha]);
  useEffect(() => {
    if (!focoItem.current) return;
    const { chave, controle } = focoItem.current;
    const destino = chave
      ? itens.current?.querySelector<HTMLElement>(
          controle
            ? `[data-item="${chave}"] [data-mover="${controle}"]`
            : `input[name="${chave}-nome"]`,
        )
      : null;
    (destino ?? adicionarItem.current)?.focus();
    focoItem.current = null;
  }, [linhas]);

  function mover(index: number, destino: number) {
    focoItem.current = {
      chave: linhas[index].chave,
      controle:
        destino === 0 || (destino > index && destino < linhas.length - 1)
          ? "descer"
          : "subir",
    };
    const copia = [...linhas];
    [copia[index], copia[destino]] = [copia[destino], copia[index]];
    definir(copia);
  }
  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (salvando || leitura) return;
    const form = new FormData(event.currentTarget);
    const campos = (nomes: string[], prefixo = "") =>
      Object.fromEntries(nomes.map((n) => [n, form.get(prefixo + n) ?? ""]));
    const responsavelId = form.get("responsavelId");
    const emailAvulso = responsavelId === RESPONSAVEL_NAO_CONSTA;
    const dados = {
      ...campos(["nome", "imagem", "descricaoCurta", "descricaoCompleta"]),
      responsavelId: emailAvulso ? null : responsavelId,
      responsavelEmail: emailAvulso
        ? (form.get("responsavelEmail") ?? "")
        : null,
      tipo,
      locais: form.getAll("local").map((valor) => {
        const [uf, area] = String(valor).split("/");
        return { uf, area };
      }),
      itens: linhas.map(({ chave, item }) => ({
        id: item?.id,
        ...campos(
          [
            "nome",
            "urlAcesso",
            "urlBase",
            "horario",
            "descricao",
            "responsavelId",
          ],
          chave + "-",
        ),
      })),
    };
    const resultado = portalRascunhoSchema.safeParse(dados);
    if (!resultado.success) {
      informarFalha({
        acao: "salvar",
        mensagem: resultado.error.issues
          .map((problema) => {
            const [campo, posicao, atributo] = problema.path;
            const rotulo =
              campo === "itens" && typeof posicao === "number"
                ? `Item ${posicao + 1} · ${rotulosItem[String(atributo)] ?? "Cadastro"}`
                : (rotulos[String(campo)] ?? "Cadastro do portal");
            if (problema.code === "too_small")
              return `${rotulo}: informe ao menos ${problema.minimum} ${problema.minimum === 1 ? "caractere" : "caracteres"}.`;
            if (problema.code === "too_big")
              return `${rotulo}: informe até ${problema.maximum} caracteres.`;
            return `${rotulo}: ${problema.code === "custom" ? problema.message : "Confira este campo."}`;
          })
          .join("\n"),
      });
      return;
    }
    aguardar("salvar");
    try {
      const r = await fetchWithAccessContext(
        "/api/gti/portais" + (portal ? "/" + portal.id : ""),
        {
          method: portal ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...resultado.data, versao: portal?.versao }),
        },
      );
      const resposta = await r.json();
      if (!r.ok) {
        aguardar(null);
        informarFalha({
          acao: "salvar",
          mensagem: resposta.mensagem ?? "Falha ao salvar o portal.",
        });
        return;
      }
      informarFalha(undefined);
      if (!portal) {
        toast.success("Portal criado como rascunho.");
        router.push(
          podeConsultar ? "/gti/portais/" + resposta.id : "/gti/portais",
        );
        return;
      }
      toast.success("Portal salvo.");
      confirmar({
        versao: resposta.versao,
        acao: "salvar",
      });
      router.refresh();
    } catch {
      informarFalha({
        acao: "salvar",
        mensagem: "Falha ao salvar. Confira a conexão.",
      });
      aguardar(null);
    }
  }

  async function alterarSituacao() {
    if (!portal || salvando || !podeAlterarStatus) return;
    abrirDialogo(false);
    aguardar("situacao");
    try {
      const response = await fetchWithAccessContext(`/api/gti/portais/${portal.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ativo: !portal.ativo, versao: portal.versao }),
      });
      const dados = await response.json();
      if (!response.ok) {
        aguardar(null);
        informarFalha({
          acao: "situacao",
          mensagem: dados.mensagem ?? "Falha ao alterar a situação do portal.",
        });
        return;
      }
      informarFalha(undefined);
      toast.success(dados.ativo ? "Portal ativado." : "Portal inativado.");
      confirmar({ versao: dados.versao, acao: "situacao" });
      router.refresh();
    } catch {
      aguardar(null);
      informarFalha({
        acao: "situacao",
        mensagem: "Falha ao alterar a situação. Confira a conexão.",
      });
    }
  }

  const acaoSituacao = portal?.ativo ? "Inativar portal" : "Ativar portal";
  const efeitoSituacao = portal?.ativo
    ? "O portal deixará de aparecer em todos os locais. Os vínculos de acesso serão preservados."
    : "Os perfis ativos vinculados terão acesso ao portal nos locais cadastrados.";
  const erroOperacao = falha && (
    <div ref={feedback} tabIndex={-1} role="alert" className={styles.error}>
      <strong>
        {falha.acao === "salvar"
          ? "O portal não foi salvo"
          : "A situação do portal não foi alterada"}
      </strong>
      <div className="whitespace-pre-line">{falha.mensagem}</div>
    </div>
  );

  return (
    <div className={styles.workspace}>
      <header className={styles.header}>
        <Link href="/gti/portais" className={styles.back}>
          <IconArrowLeft aria-hidden="true" size={16} /> Gestão de portais
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1>{portal?.nome ?? "Novo portal"}</h1>
          {portal && (
            <Link
              href={`/gti/portais/${portal.id}/historico`}
              className={buttonClassName("outline")}
            >
              <IconHistory aria-hidden="true" size={18} />
              Histórico
            </Link>
          )}
        </div>
      </header>
      <form onSubmit={salvar} className={styles.layout}>
        <fieldset disabled={leitura || salvando} className={styles.editor}>
          <legend className="sr-only">Conteúdo do portal</legend>
          <section className={styles.section}>
            <h2>Identificação</h2>
            {!leitura && (
              <p className="text-sm text-secondary">
                <span aria-hidden="true">* </span>Campos obrigatórios. Os campos
                marcados com “para publicar” podem ficar em branco no rascunho.
              </p>
            )}
            <div className={styles.pair}>
              <Campo
                nome="nome"
                label="Nome do portal"
                valor={portal?.nome}
                limite={100}
                obrigatorio
              />
              <div>
                <span className={styles.label}>
                  <span>
                    Tipo de portal<span aria-hidden="true"> *</span>
                  </span>
                </span>
                <Select
                  value={tipo}
                  onValueChange={setTipo}
                  disabled={leitura}
                  required
                >
                  <SelectTrigger aria-label="Tipo de portal">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LINKS_FORMULARIOS">
                      Links e formulários
                    </SelectItem>
                    <SelectItem value="PAINEIS_BI">Painéis de BI</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Campo
              nome="descricaoCurta"
              label="Descrição curta"
              valor={portal?.descricaoCurta}
              limite={200}
              obrigatorio={portal?.ativo}
              paraPublicar
            />
            <label className={styles.field}>
              Descrição completa
              <Textarea
                className="min-h-20"
                rows={3}
                name="descricaoCompleta"
                maxLength={3000}
                defaultValue={portal?.descricaoCompleta ?? ""}
              />
            </label>
            <Campo
              nome="imagem"
              label="Endereço da imagem"
              valor={portal?.imagem}
            />
          </section>
          <section className={styles.section}>
            <h2>Responsabilidade e exibição</h2>
            <PortalResponsavel
              nome="responsavelId"
              inicial={portal?.responsavel}
              emailInicial={portal?.responsavelEmail ?? null}
              leitura={leitura}
            />
            <fieldset className={styles.locations}>
              <legend>
                <span>
                  Locais de exibição<span aria-hidden="true"> *</span> para
                  publicar
                </span>
              </legend>
              <div>
                {Object.values(estadosLotacao).map(({ uf, nome: estado }) => (
                  <fieldset key={uf}>
                    <legend>{estado}</legend>
                    {["OPERACIONAL", "COMERCIAL"].map((area) => (
                      <label key={area}>
                        <Checkbox
                          disabled={leitura || salvando}
                          name="local"
                          value={uf + "/" + area}
                          defaultChecked={portal?.locais.some(
                            (l) => l.uf === uf && l.area === area,
                          )}
                        />
                        {area === "OPERACIONAL" ? "Operacional" : "Comercial"}
                      </label>
                    ))}
                  </fieldset>
                ))}
              </div>
            </fieldset>
          </section>
          <section ref={itens} className={styles.section}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2>
                <span>
                  Itens de acesso<span aria-hidden="true"> *</span>{" "}
                  <span className="text-sm font-normal text-secondary">
                    pelo menos um para publicar
                  </span>
                </span>
              </h2>
              {!leitura && (
                <Button
                  ref={adicionarItem}
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const chave = crypto.randomUUID();
                    focoItem.current = { chave };
                    definir((atuais) => [...atuais, { chave }]);
                  }}
                >
                  <IconPlus aria-hidden="true" size={16} />
                  Adicionar item
                </Button>
              )}
            </div>
            {!linhas.length && (
              <div className={styles.empty}>
                <p className="font-medium text-foreground">
                  Nenhum item de acesso cadastrado.
                </p>
                {!leitura && (
                  <p className="mt-1">
                    Adicione um item com o endereço que as pessoas devem
                    acessar.
                  </p>
                )}
              </div>
            )}
            {linhas.map(({ chave, item }, index) => (
              <fieldset className={styles.item} key={chave} data-item={chave}>
                <legend>Item {index + 1}</legend>
                <div className={styles.pair}>
                  <Campo
                    nome={chave + "-nome"}
                    label="Nome do item"
                    valor={item?.nome}
                    limite={100}
                    obrigatorio
                  />
                  <Campo
                    nome={chave + "-urlAcesso"}
                    label="Endereço de acesso"
                    valor={item?.urlAcesso}
                    obrigatorio
                  />
                  <Campo
                    nome={chave + "-descricao"}
                    label="Descrição do item"
                    valor={item?.descricao}
                    limite={300}
                  />
                </div>
                <BiCampos
                  chave={chave}
                  item={item}
                  bi={tipo === "PAINEIS_BI"}
                />
                <PortalResponsavel
                  nome={chave + "-responsavelId"}
                  inicial={item?.responsavel}
                  leitura={leitura}
                />
                {!leitura && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      type="button"
                      data-mover="subir"
                      disabled={!index}
                      onClick={() => mover(index, index - 1)}
                    >
                      Subir
                    </Button>
                    <Button
                      variant="outline"
                      type="button"
                      data-mover="descer"
                      disabled={index === linhas.length - 1}
                      onClick={() => mover(index, index + 1)}
                    >
                      Descer
                    </Button>
                    <Button
                      variant="outline"
                      type="button"
                      onClick={() => {
                        focoItem.current = {
                          chave:
                            linhas[index + 1]?.chave ??
                            linhas[index - 1]?.chave,
                        };
                        definir((atuais) =>
                          atuais.filter((linha) => linha.chave !== chave),
                        );
                      }}
                    >
                      Remover item
                    </Button>
                  </div>
                )}
              </fieldset>
            ))}
          </section>
        </fieldset>
        <aside ref={painel} className={styles.actions}>
          <h2>Publicação</h2>
          <Badge variant={portal?.ativo ? "success" : "neutral"}>
            {portal ? (portal.ativo ? "Ativo" : "Inativo") : "Rascunho"}
          </Badge>
          {portal && (
            <Link
              prefetch={false}
              className="w-fit rounded-sm text-sm font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              href={`/gti/portais/${portal.id}/perfis?origem=portal`}
            >
              Perfis com acesso
            </Link>
          )}
          {!portal && (
            <p>
              O portal será salvo como rascunho. Você pode completar os itens e
              locais antes de ativá-lo.
            </p>
          )}
          {falha?.acao === "salvar" && erroOperacao}
          {!leitura && (
            <Button
              data-acao="salvar"
              type="submit"
              className="w-full"
              disabled={salvando}
            >
              {operacao === "salvar" ? <LoadingLabel>Salvando…</LoadingLabel> : "Salvar portal"}
            </Button>
          )}
          {portal && podeAlterarStatus && (
            <section className="space-y-3 border-t border-border pt-4">
              {!portal._count.perfis && <p>Nenhum perfil possui acesso.</p>}
              {falha?.acao === "situacao" && erroOperacao}
              <Button
                ref={botaoSituacao}
                type="button"
                data-acao="situacao"
                variant="outline"
                className="w-full"
                disabled={salvando}
                aria-haspopup="dialog"
                onClick={() => abrirDialogo(true)}
              >
                {operacao === "situacao" ? <LoadingLabel>Alterando situação…</LoadingLabel> : acaoSituacao}
              </Button>
            </section>
          )}
          {portal?.ativo && !leitura && (
            <p>
              Salvar altera imediatamente o conteúdo em todas as aparições do
              portal.
            </p>
          )}
        </aside>
      </form>
      {portal && podeAlterarStatus && (
        <Dialog open={dialogoAberto} onOpenChange={abrirDialogo}>
          <DialogContent
            className="max-w-md"
            initialFocus={cancelarSituacao}
            finalFocus={botaoSituacao}
          >
            <DialogHeader>
              <div className="min-w-0 space-y-1.5">
                <DialogTitle>{acaoSituacao}</DialogTitle>
                <DialogDescription className="wrap-anywhere">
                  {portal.nome}
                </DialogDescription>
              </div>
            </DialogHeader>
            <div className="min-h-0 space-y-3 overflow-y-auto px-5 py-4 text-sm sm:px-7">
              <p>{efeitoSituacao}</p>
              {!leitura && (
                <p>
                  Alterações de conteúdo ainda não salvas serão descartadas.
                </p>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-border p-5 sm:px-7">
              <DialogClose
                ref={cancelarSituacao}
                render={<Button type="button" variant="outline" />}
              >
                Cancelar
              </DialogClose>
              <Button type="button" onClick={() => void alterarSituacao()}>
                {acaoSituacao}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
function BiCampos({ chave, item, bi }: Linha & { bi: boolean }) {
  const [base, setBase] = useState(item?.urlBase ?? "");
  const [horario, setHorario] = useState(item?.horario ?? "");
  if (!bi && !base && !horario) return null;
  return (
    <div>
      {!bi && (
        <p>
          Limpe os campos exclusivos de BI deste item para salvar como Links.
        </p>
      )}
      <label>
        Endereço da base
        <Input
          name={chave + "-urlBase"}
          value={base}
          onChange={(e) => setBase(e.target.value)}
        />
      </label>
      <label>
        Horário de atualização
        <Input
          name={chave + "-horario"}
          maxLength={200}
          value={horario}
          onChange={(e) => setHorario(e.target.value)}
        />
      </label>
    </div>
  );
}
