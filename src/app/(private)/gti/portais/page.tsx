import Link from "next/link";
import { PageContainer } from "@/core/layout/page-container";
import {
  hasPermission,
  requireAnyPermission,
} from "@/modules/auth/authorization/authorization.server";
import { portais } from "@/modules/gti/portais.http";
import { gerenciar, visualizar } from "@/modules/gti/portais.service";
import { PortalEditor } from "@/modules/gti/components/portal-editor";

export default async function PortaisPage({
  searchParams,
}: {
  searchParams: Promise<{ criado?: string }>;
}) {
  await requireAnyPermission([visualizar, gerenciar]);
  const [leitura, edicao] = await Promise.all([
    hasPermission(visualizar),
    hasPermission(gerenciar),
  ]);
  const lista = leitura ? await portais.listar() : [];
  return (
    <PageContainer>
      <h1 className="text-2xl font-semibold">Gestão de portais</h1>
      {(await searchParams).criado === "1" && (
        <p role="status">Portal salvo.</p>
      )}
      {leitura && (
        <section>
          <h2>Portais cadastrados</h2>
          {lista.length ? (
            <ul>
              {lista.map((p) => (
                <li key={p.id}>
                  <Link className="underline" href={"/gti/portais/" + p.id}>
                    {p.nome}
                  </Link>{" "}
                  · {p.ativo ? "Ativo" : "Inativo"}
                </li>
              ))}
            </ul>
          ) : (
            <p>Nenhum portal cadastrado.</p>
          )}
        </section>
      )}
      {edicao && (
        <section>
          <h2>Novo portal inativo</h2>
          <PortalEditor podeConsultar={leitura} />
        </section>
      )}
    </PageContainer>
  );
}
