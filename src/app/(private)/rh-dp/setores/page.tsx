import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { Setores } from "@/modules/rh/setores/setores";
export default async function Page() {
  await requirePermission("rh.setores.visualizar");
  return <Setores />;
}
