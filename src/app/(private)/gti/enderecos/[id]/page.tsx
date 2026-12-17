import { notFound } from "next/navigation";
import { z } from "zod";
import { acesso, repo } from "@/modules/enderecos/runtime";
import { Editor } from "@/modules/enderecos/editor";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const rights = await acesso();
  const { id } = await params;
  if (id === "novo" ? !rights.editar : !z.uuid().safeParse(id).success)
    notFound();
  const cadastro = id === "novo" ? null : await repo.obter(id);
  if (id !== "novo" && !cadastro) notFound();
  const [estados, historico] = await Promise.all([
    repo.estados(),
    cadastro ? repo.historico(id) : [],
  ]);
  return (
    <Editor
      key={id + ":" + cadastro?.versao}
      {...rights}
      cadastro={cadastro}
      estados={estados}
      historico={historico}
    />
  );
}
