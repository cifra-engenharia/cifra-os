import type { ReactNode } from "react";

import {
  AccessContextProvider,
  AccessContextContent,
} from "@/modules/auth/incorporacao/incorporacao.client";
import { AuthenticatedLayout } from "@/core/layout/authenticated-layout";
import { NomePerfil } from "@/core/layout/nome-perfil";
import { createAuthorizationRuntime } from "@/modules/auth/authorization/runtime";
import { resolverNavegacaoAutenticada } from "@/modules/gti/catalogo-portais.service";
import { createPerfilRuntime } from "@/modules/perfil/runtime";

export default async function PrivateLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { access, somentePortais } = await resolverNavegacaoAutenticada();
  const [{ authorization }, perfilResumo] = await Promise.all([
    createAuthorizationRuntime(),
    access.tipoUsuario === "REGULAR"
      ? createPerfilRuntime().obterResumo(access.usuarioId)
      : Promise.resolve(null),
  ]);
  const permissions = await authorization.resolveEffectivePermissions(access);

  return (
    <AccessContextProvider
      key={access.contextoAcesso ?? "original"}
      revision={access.contextoAcesso ?? null}
    >
      <AuthenticatedLayout
        user={{
          identificacao: access.identificacao,
          tipoUsuario: access.tipoUsuario,
          somentePortais,
          nome: perfilResumo?.nome ?? null,
          fotoId: perfilResumo?.exibirFoto ? access.usuarioId : null,
        }}
        permissions={[...permissions]}
        incorporatedEmail={access.incorporacao?.email}
      >
        <AccessContextContent>
          <NomePerfil value={perfilResumo?.nome ?? null}>{children}</NomePerfil>
        </AccessContextContent>
      </AuthenticatedLayout>
    </AccessContextProvider>
  );
}
