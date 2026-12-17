import { acesso, repo } from "@/modules/enderecos/runtime";
import { Gestao } from "@/modules/enderecos/gestao";
export default async function Page() {
  const rights = await acesso();
  const [lista, estados] = await Promise.all([repo.listar(), repo.estados()]);
  return <Gestao {...rights} lista={lista} estados={estados} />;
}
