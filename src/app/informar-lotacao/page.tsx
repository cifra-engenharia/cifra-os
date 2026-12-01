import { redirect } from "next/navigation";
import { AuthPageFrame } from "@/modules/auth/components/auth-page-frame";
import { InformarLotacaoForm } from "@/modules/auth/lotacao/informar-lotacao-form";
import { lotacao } from "@/modules/auth/lotacao/lotacao.server";
import { requirePrivateRouteAccess } from "@/modules/auth/session/private-route.server";

export default async function InformarLotacaoPage() {
  const access = await requirePrivateRouteAccess();
  if (access.tipoUsuario === "ADMIN" || await lotacao.obter(access.usuarioId)) {
    redirect("/");
  }

  return (
    <AuthPageFrame description="Seu estado de lotação define quais áreas você vê em Portais.">
      <InformarLotacaoForm />
    </AuthPageFrame>
  );
}
