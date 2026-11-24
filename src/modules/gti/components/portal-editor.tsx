"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import styles from "./portal-editor.module.css";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectItem,
  SelectContent,
} from "@/components/ui/select";
import { portalRascunhoSchema } from "../portal-rascunho";
import type { PortalDetalhe } from "../portais.repository";
import { PortalResponsavel } from "./portal-responsavel";

type Linha = { chave: string; item?: PortalDetalhe["itens"][number] };
function Campo({
  nome,
  label,
  valor,
  limite,
  obrigatorio,
}: {
  nome: string;
  label: string;
  valor?: string | null;
  limite?: number;
  obrigatorio?: boolean;
}) {
  return (
    <label className={styles.field}>
      {label}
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
  mensagem: string;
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
  const [mensagem, informar] = useState(confirmacao?.mensagem ?? "");
  const painel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (confirmacao)
      painel.current
        ?.querySelector<HTMLButtonElement>(
          `button[data-acao="${confirmacao.acao}"]`,
        )
        ?.focus();
  }, [confirmacao]);
  const [salvando, aguardar] = useState(false);
  function mover(index: number, destino: number) {
    const copia = [...linhas];
    [copia[index], copia[destino]] = [copia[destino], copia[index]];
    definir(copia);
  }
  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const campos = (nomes: string[], prefixo = "") =>
      Object.fromEntries(nomes.map((n) => [n, form.get(prefixo + n) ?? ""]));
    const dados = {
      ...campos([
        "nome",
        "imagem",
        "descricaoCurta",
        "descricaoCompleta",
        "responsavelId",
      ]),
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
      informar(
        resultado.error.issues
          .map((i) =>
            i.path[0] === "itens"
              ? "Item " +
                (Number(i.path[1]) + 1) +
                " · " +
                String(i.path[2]) +
                ": " +
                i.message
              : i.path.join(".") + ": " + i.message,
          )
          .join("\n"),
      );
      return;
    }
    aguardar(true);
    try {
      const r = await fetch(
        "/api/gti/portais" + (portal ? "/" + portal.id : ""),
        {
          method: portal ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...resultado.data, versao: portal?.versao }),
        },
      );
      const resposta = await r.json();
      if (!r.ok) {
        aguardar(false);
        informar(resposta.mensagem ?? "Falha ao salvar o portal.");
        return;
      }
      if (!portal) {
        router.push(
          podeConsultar
            ? "/gti/portais/" + resposta.id
            : "/gti/portais?criado=1",
        );
        return;
      }
      confirmar({
        versao: resposta.versao,
        acao: "salvar",
        mensagem: "Portal salvo.",
      });
      router.refresh();
    } catch {
      informar("Falha ao salvar. Confira a conexão.");
      aguardar(false);
    }
  }
  return (
    <div className={styles.workspace}>
      <header className={styles.header}>
        <Link href="/gti/portais" className={styles.back}>
          ← Gestão de portais
        </Link>
        <h1>{portal?.nome ?? "Novo portal"}</h1>
      </header>
      <form onSubmit={salvar} className={styles.layout}>
        <fieldset disabled={leitura || salvando} className={styles.editor}>
          <legend className="sr-only">Conteúdo do portal</legend>
          <section className={styles.section}>
            <h2>Identificação</h2>
            <div className={styles.pair}>
              <Campo
                nome="nome"
                label="Nome do portal"
                valor={portal?.nome}
                limite={100}
                obrigatorio
              />
              <div>
                <span className={styles.label}>Tipo de portal</span>
                <Select value={tipo} onValueChange={setTipo} disabled={leitura}>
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
            />
            <label className={styles.field}>
              Descrição completa
              <textarea
                className={styles.textarea}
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
              leitura={leitura}
            />
            <fieldset className={styles.locations}>
              <legend>Locais de exibição</legend>
              <div>
                {[
                  ["AL", "Alagoas"],
                  ["SE", "Sergipe"],
                  ["PE", "Pernambuco"],
                ].map(([uf, estado]) => (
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
          <section className={styles.section}>
            <h2>Itens de acesso</h2>
            {!linhas.length && (
              <p className={styles.empty}>Nenhum item de acesso cadastrado.</p>
            )}{" "}
            {linhas.map(({ chave, item }, index) => (
              <fieldset className={styles.item} key={chave}>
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
                      disabled={!index}
                      onClick={() => mover(index, index - 1)}
                    >
                      Subir
                    </Button>
                    <Button
                      variant="outline"
                      type="button"
                      disabled={index === linhas.length - 1}
                      onClick={() => mover(index, index + 1)}
                    >
                      Descer
                    </Button>
                    <Button
                      variant="outline"
                      type="button"
                      onClick={() =>
                        definir((atuais) =>
                          atuais.filter((linha) => linha.chave !== chave),
                        )
                      }
                    >
                      Remover item
                    </Button>
                  </div>
                )}
              </fieldset>
            ))}
            {!leitura && (
              <div className="flex gap-3">
                <Button
                  type="button"
                  onClick={() =>
                    definir([...linhas, { chave: crypto.randomUUID() }])
                  }
                >
                  Adicionar item
                </Button>
              </div>
            )}
          </section>
        </fieldset>
        <aside ref={painel} className={styles.actions}>
          <h2>Publicação</h2>
          <Badge variant={portal?.ativo ? "success" : "neutral"}>
            {portal?.ativo ? "Ativo" : "Inativo"}
          </Badge>
          {portal && (
            <Link
              prefetch={false}
              className="text-sm font-medium underline"
              href={`/gti/portais/${portal.id}/perfis`}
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
          {!leitura && (
            <Button
              data-acao="salvar"
              type="submit"
              className="w-full"
              disabled={salvando}
            >
              {salvando ? "Aguarde…" : "Salvar portal"}
            </Button>
          )}{" "}
          {portal && podeAlterarStatus && (
            <section className="space-y-3 border-t border-border pt-4">
              <p>
                {portal.ativo
                  ? "Inativar retira o portal da consulta em todos os locais e preserva os vínculos."
                  : "Ao ativar, os perfis ativos vinculados terão acesso em todos os locais cadastrados."}
              </p>
              {!portal._count.perfis && <p>Nenhum perfil possui acesso</p>}
              <Button
                type="button"
                data-acao="situacao"
                variant="outline"
                className="w-full"
                disabled={salvando}
                onClick={async () => {
                  if (
                    !window.confirm(
                      "Confirmar a mudança de situação? Alterações de conteúdo ainda não salvas serão descartadas.",
                    )
                  )
                    return;
                  aguardar(true);
                  try {
                    const response = await fetch(
                      "/api/gti/portais/" + portal.id + "/status",
                      {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          ativo: !portal.ativo,
                          versao: portal.versao,
                        }),
                      },
                    );
                    const dados = await response.json();
                    if (!response.ok) {
                      aguardar(false);
                      informar(dados.mensagem ?? "Falha ao alterar situação.");
                    } else {
                      confirmar({
                        versao: dados.versao,
                        acao: "situacao",
                        mensagem: dados.ativo
                          ? "Portal ativado."
                          : "Portal inativado.",
                      });
                      router.refresh();
                    }
                  } catch {
                    informar("Falha ao alterar situação. Confira a conexão.");

                    aguardar(false);
                  }
                }}
              >
                {portal.ativo ? "Inativar portal" : "Ativar portal"}
              </Button>
            </section>
          )}
          {portal?.ativo && !leitura && (
            <p>
              Salvar altera imediatamente o conteúdo em todas as aparições do
              portal.
            </p>
          )}
          {mensagem && (
            <p role="status" className="whitespace-pre-line">
              {mensagem}
            </p>
          )}
        </aside>
      </form>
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
