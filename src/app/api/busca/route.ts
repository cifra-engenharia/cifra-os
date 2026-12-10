import { z } from "zod";
import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import { BUSCA_MAX, BUSCA_MIN } from "@/modules/busca/busca";
import { buscarRegistros } from "@/modules/busca/busca.service";

const consulta = z.object({
  termo: z.string().trim().min(BUSCA_MIN).max(BUSCA_MAX),
});

export async function POST(request: Request) {
  try {
    const { termo } = consulta.parse(await request.json().catch(() => null));
    return privateApiJson(await buscarRegistros(termo));
  } catch (error) {
    return privateApiError(error);
  }
}
