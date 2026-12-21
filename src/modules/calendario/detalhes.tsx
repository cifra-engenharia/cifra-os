import {
  IconCalendar,
  IconMapPin,
  IconExternalLink,
  IconUsers,
  IconUser,
  IconCake,
} from "@tabler/icons-react";
import type { ReactNode } from "react";
import { UsuarioAvatar } from "@/components/ui/usuario-avatar";
import { estadosLotacao } from "@/core/lotacao/estados";
import type { Aniversariante } from "@/modules/mapa-usuarios/calendario";
import { permite, publico, type Dados, type Evento } from "./service";
import { cores, dataBR } from "./visual";

function Linha({
  icone,
  rotulo,
  children,
}: {
  icone: ReactNode;
  rotulo: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 py-3">
      <dt className="flex items-center gap-3 text-sm text-secondary">
        <span aria-hidden>{icone}</span>
        {rotulo}
      </dt>
      <dd className="mt-1 pl-8 font-medium wrap-anywhere">{children}</dd>
    </div>
  );
}

export function Aniversario({ pessoa }: { pessoa: Aniversariante }) {
  const data = new Date(Date.UTC(2000, pessoa.mes - 1, pessoa.dia));
  return (
    <>
      <div className="flex items-center gap-4">
        <UsuarioAvatar nome={pessoa.nome} fotoId={pessoa.fotoId} size="lg" />
        <h2 className="text-xl font-bold wrap-anywhere">{pessoa.nome}</h2>
      </div>
      <dl className="border-t border-border">
        <Linha icone={<IconCake size={20} />} rotulo="Aniversário">
          {data.toLocaleDateString("pt-BR", {
            day: "numeric",
            month: "long",
            timeZone: "UTC",
          })}
        </Linha>
      </dl>
    </>
  );
}

export function Detalhes({
  evento: e,
  dados,
  carregando,
}: {
  evento: Evento;
  dados: Dados;
  carregando?: ReactNode;
}) {
  const mesmoDia = e.inicio.slice(0, 10) === e.fim.slice(0, 10);
  const detalhar = !e.todos && permite(dados.grants, "editar", e.proprio);
  const destinatarios = detalhar
    ? dados.usuarios.filter((p) => publico(e, p))
    : [];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span
          className={"rounded-full px-3 py-1 font-medium " + cores[e.categoria]}
        >
          {e.categoria}
        </span>
        <span className={e.cancelado ? "text-danger" : "text-secondary"}>
          {e.cancelado ? "Cancelado" : "Publicado"}
        </span>
      </div>
      <div className="grid min-w-0 gap-2">
        <h2 className="text-2xl font-bold wrap-anywhere">{e.titulo}</h2>
        {e.descricao && (
          <p className="whitespace-pre-wrap wrap-anywhere text-secondary">
            {e.descricao}
          </p>
        )}
      </div>
      <dl className="divide-y divide-border border-y border-border">
        <Linha
          icone={<IconCalendar size={20} />}
          rotulo={e.diaInteiro ? "Dia inteiro" : "Data e horário de Brasília"}
        >
          {dataBR(e.inicio)}
          {!e.diaInteiro && (mesmoDia ? " das " : " às ") + e.inicio.slice(11)}
          {!mesmoDia && " até " + dataBR(e.fim)}
          {!e.diaInteiro && " às " + e.fim.slice(11)}
        </Linha>
        {e.local && (
          <Linha icone={<IconMapPin size={20} />} rotulo="Local">
            {e.local}
          </Linha>
        )}
        {e.link && (
          <Linha
            icone={<IconExternalLink size={20} />}
            rotulo="Link da reunião"
          >
            <a
              className="underline underline-offset-4"
              target="_blank"
              rel="noopener noreferrer"
              href={e.link}
            >
              {e.link}
            </a>
          </Linha>
        )}
        <Linha icone={<IconUsers size={20} />} rotulo="Público">
          {e.todos ? "Todos os funcionários" : "Público específico"}
          {detalhar &&
            (carregando ?? (
              <div className="mt-2 grid gap-1 text-sm font-normal">
                {e.ufs.length > 0 && (
                  <p>
                    Estados ·{" "}
                    {e.ufs.map((uf) => estadosLotacao[uf].nome).join(", ")}
                  </p>
                )}
                {e.setores.length > 0 && (
                  <p>
                    Setores ·{" "}
                    {e.setores
                      .map(
                        (id) =>
                          dados.setores.find((s) => s.id === id)?.nome ??
                          "Setor inativo",
                      )
                      .join(", ")}
                  </p>
                )}
                {e.pessoas.length > 0 && (
                  <p>
                    Funcionários selecionados ·{" "}
                    {e.pessoas
                      .map(
                        (id) =>
                          dados.usuarios.find((p) => p.id === id)?.nome ??
                          "Conta indisponível",
                      )
                      .join(", ")}
                  </p>
                )}
                <details className="mt-1">
                  <summary className="cursor-pointer font-semibold">
                    {destinatarios.length}{" "}
                    {destinatarios.length === 1
                      ? "destinatário atual"
                      : "destinatários atuais"}
                  </summary>
                  <ul className="mt-2 max-h-40 overflow-y-auto rounded-xl bg-surface-muted p-3">
                    {destinatarios.map((p) => (
                      <li key={p.id}>{p.nome}</li>
                    ))}
                  </ul>
                </details>
              </div>
            ))}
        </Linha>
        <Linha icone={<IconUser size={20} />} rotulo="Publicado por">
          {e.autor}
        </Linha>
      </dl>
    </>
  );
}
