import { redirect } from "next/navigation";
import { AuthPageFrame } from "@/modules/auth/components/auth-page-frame";
import {
  AccessContextContent,
  AccessContextProvider,
  IncorporacaoBanner,
} from "@/modules/auth/incorporacao/incorporacao.client";
import { InformarLotacaoForm } from "@/modules/auth/lotacao/informar-lotacao-form";
import { lotacao } from "@/modules/auth/lotacao/lotacao.server";
import { requirePrivateRouteAccess } from "@/modules/auth/session/private-route.server";

export default async function InformarLotacaoPage() {
  const access = await requirePrivateRouteAccess();
  if (access.tipoUsuario === "ADMIN" || await lotacao.obter(access.usuarioId)) {
    redirect("/portais");
  }

  return (
    <AccessContextProvider
      key={access.contextoAcesso ?? "original"}
      revision={access.contextoAcesso ?? null}
    >
      {access.incorporacao ? (
        <IncorporacaoBanner email={access.incorporacao.email} />
      ) : null}
      <AccessContextContent>
        <AuthPageFrame description="Seu estado de lotação define quais áreas você vê em Portais.">
          <InformarLotacaoForm />
        </AuthPageFrame>
      </AccessContextContent>
    </AccessContextProvider>
  );
}
