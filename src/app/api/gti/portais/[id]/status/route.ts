import { z } from "zod";
import { portais, responder } from "@/modules/gti/portais.http";
import { alterarStatus } from "@/modules/gti/portais.service";

const entrada = z.strictObject({
  ativo: z.boolean(),
  versao: z.number().int().positive(),
});
export function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return responder(
    "portais.status",
    alterarStatus,
    async (executor, requestId) => {
      const id = z.uuid().parse((await params).id);
      const { ativo, versao } = entrada.parse(await request.json());
      return portais.alterarStatus(id, versao, ativo, executor, requestId);
    },
  );
}
