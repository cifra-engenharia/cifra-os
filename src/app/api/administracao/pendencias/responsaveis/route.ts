import { createAdminCorrelation } from "@/modules/admin/correlation";
import { createPendenciaRuntime } from "@/modules/admin/pendencias/runtime";
import { pendenciaHttpError } from "@/modules/admin/pendencias/pendencias.http";

export async function GET() {
  const correlation = createAdminCorrelation("pendencias.responsaveis");
  try {
    return correlation.json(await createPendenciaRuntime().responsaveis());
  } catch (error) {
    return pendenciaHttpError(error, correlation);
  }
}
