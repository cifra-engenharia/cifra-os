import { redirect } from "next/navigation";
import { resolverEntradaAutenticada } from "@/modules/gti/catalogo-portais.service";
import { HomeContent } from "../home-content";

export default async function Home() {
  const { inicio } = await resolverEntradaAutenticada();
  if (inicio === "/portais") redirect(inicio);
  return <HomeContent />;
}
