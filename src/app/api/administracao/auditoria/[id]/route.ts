import { auditGet } from "@/modules/admin/auditoria/consulta.http";
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return auditGet(request, "detail", (await context.params).id);
}
