import { requireAuthenticatedUser } from "@/modules/auth/authorization/authorization.server";
import { Calendario } from "@/modules/calendario/calendario";
export default async function Page() {
  await requireAuthenticatedUser();
  return <Calendario />;
}
