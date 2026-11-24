"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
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
    <label className="block">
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
export function PortalEditor({
  portal,
  leitura = false,
  podeConsultar = true,
}: {
  portal?: PortalDetalhe;
  leitura?: boolean;
  podeConsultar?: boolean;
}) {
  const router = useRouter();
  const [tipo, setTipo] = useState<string>(portal?.tipo ?? "LINKS_FORMULARIOS");
  const [linhas, definir] = useState<Linha[]>(
    () => portal?.itens.map((item) => ({ chave: item.id, item })) ?? [],
  );
  const [mensagem, informar] = useState("");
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
        informar(resposta.mensagem ?? "Falha ao salvar o portal.");
        return;
      }
      if (!portal && !podeConsultar) {
        window.location.assign("/gti/portais?criado=1");
        return;
      }
      if (!portal) router.push("/gti/portais/" + resposta.id);
      router.refresh();
      informar("Portal salvo.");
    } catch {
      informar("Falha ao salvar. Confira a conexão.");
    } finally {
      aguardar(false);
    }
  }
  return (
    <form onSubmit={salvar} className="max-w-3xl space-y-5">
      <fieldset disabled={leitura || salvando} className="space-y-4">
        <Campo
          nome="nome"
          label="Nome do portal"
          valor={portal?.nome}
          limite={100}
          obrigatorio
        />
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
        <Campo
          nome="descricaoCurta"
          label="Descrição curta"
          valor={portal?.descricaoCurta}
          limite={200}
        />
        <label className="block">
          Descrição completa
          <textarea
            className="block w-full rounded border p-2"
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
        <PortalResponsavel
          nome="responsavelId"
          inicial={portal?.responsavel}
          leitura={leitura}
        />
        <fieldset>
          <legend>Locais de exibição</legend>
          {["AL", "SE", "PE"].flatMap((uf) =>
            ["OPERACIONAL", "COMERCIAL"].map((area) => (
              <label className="flex items-center gap-2" key={uf + area}>
                <Checkbox
                  name="local"
                  value={uf + "/" + area}
                  defaultChecked={portal?.locais.some(
                    (l) => l.uf === uf && l.area === area,
                  )}
                />
                {uf} · {area}
              </label>
            )),
          )}
        </fieldset>
        <h2>Itens de acesso</h2>
        {linhas.map(({ chave, item }, index) => (
          <fieldset className="space-y-3 rounded border p-4" key={chave}>
            <legend>Item {index + 1}</legend>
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
            <BiCampos chave={chave} item={item} bi={tipo === "PAINEIS_BI"} />
            <PortalResponsavel
              nome={chave + "-responsavelId"}
              inicial={item?.responsavel}
              leitura={leitura}
            />
            {!leitura && (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={!index}
                  onClick={() => mover(index, index - 1)}
                >
                  Subir
                </Button>
                <Button
                  type="button"
                  disabled={index === linhas.length - 1}
                  onClick={() => mover(index, index + 1)}
                >
                  Descer
                </Button>
                <Button
                  type="button"
                  onClick={(e) => {
                    const form = e.currentTarget.form;
                    const nome = form
                      ? new FormData(form).get(chave + "-nome")
                      : "";
                    if (
                      window.confirm(
                        "Remover o item " +
                          (nome || index + 1) +
                          " deste cadastro?",
                      )
                    )
                      definir(linhas.filter((l) => l.chave !== chave));
                  }}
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
            <Button type="submit" disabled={salvando}>
              Salvar portal
            </Button>
          </div>
        )}
      </fieldset>
      {mensagem && (
        <p role="status" className="whitespace-pre-line">
          {mensagem}
        </p>
      )}
    </form>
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
