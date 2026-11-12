import { auditGet } from "@/modules/admin/auditoria/consulta.http";
export const GET = (request: Request) => auditGet(request, "export");
