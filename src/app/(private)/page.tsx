import type { Metadata } from "next";

import { requireLotacao } from "@/modules/auth/lotacao/lotacao.server";
import { InicioMapaView } from "@/modules/mapa-usuarios/components/inicio-mapa-view";

export const metadata: Metadata = {
  title: "Início | CIFRA OS",
};

export default async function Home() {
  await requireLotacao();
  return <InicioMapaView inicial={new Date()} />;
}
