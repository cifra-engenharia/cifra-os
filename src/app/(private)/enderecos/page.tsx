import { requireLotacao } from "@/modules/auth/lotacao/lotacao.server";
import { repo } from "@/modules/enderecos/runtime";
import { Diretorio } from "@/modules/enderecos/diretorio";
export default async function Page() {
  const { access, ufLotacao } = await requireLotacao();
  const [lista, estados] = await Promise.all([repo.ativos(), repo.estados()]);
  return (
    <Diretorio
      lista={lista}
      estados={estados}
      usuario={access.usuarioId}
      lotacao={ufLotacao}
    />
  );
}
