import { redirect } from "next/navigation";
import { requireLotacao } from "@/modules/auth/lotacao/lotacao.server";

export default async function Home() {
  await requireLotacao();
  redirect("/portais");
}
