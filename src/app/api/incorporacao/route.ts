import { z } from "zod";
import { getAppUrl } from "@/core/config/env-server";
import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";
import {
  changeIncorporation,
  resolveIncorporatedAccess,
} from "@/modules/auth/incorporacao/runtime";

const changeSchema = z.object({
  targetId: z.uuid().nullable(),
  expectedContext: z.uuid().nullable(),
});

export async function POST(request: Request) {
  if (
    request.headers.get("origin") !== new URL(getAppUrl()).origin ||
    !request.headers.get("content-type")?.startsWith("application/json")
  ) {
    return privateApiJson(
      { mensagem: "Origem da solicitação inválida." },
      { status: 403 },
    );
  }
  try {
    const input = changeSchema.safeParse(await request.json());
    if (!input.success)
      return privateApiJson(
        { mensagem: "Solicitação inválida." },
        { status: 400 },
      );
    return privateApiJson(await changeIncorporation(input.data));
  } catch (error) {
    return privateApiError(error);
  }
}

export async function GET() {
  try {
    const access = await resolveIncorporatedAccess();
    if (access.status !== "AUTORIZADO")
      return privateApiJson(null, { status: 401 });
    return privateApiJson({ revision: access.contextoAcesso ?? null });
  } catch (error) {
    return privateApiError(error);
  }
}
