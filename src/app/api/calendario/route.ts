import { z } from "zod";
import { createAuthorizationRuntime } from "@/modules/auth/authorization/runtime";
import {
  listarSetores,
  salvarSetor,
  consultar,
  proximos,
  opcoesPublico,
  publicar,
} from "@/modules/calendario/repository";
import { Falha, hoje } from "@/modules/calendario/service";
import { preferencia } from "@/modules/calendario/google";
import { currentAuditIncorporation } from "@/modules/auth/incorporacao/request-context.server";
import {
  privateApiJson as json,
  privateApiError,
} from "@/core/http/private-api-response";
async function handle(req: Request) {
  try {
    const { authorization } = await createAuthorizationRuntime();
    const user = await authorization.requireAuthenticatedUser(),
      id = user.usuarioId;
    const grants = Array.from(
      await authorization.resolveEffectivePermissions(user),
    );
    const params = new URL(req.url).searchParams;
    const incorporado =
      !!user.incorporacao || !!(await currentAuditIncorporation());
    const setores = params.has("setores");
    if (
      setores &&
      !grants.includes("*") &&
      !grants.includes("rh.setores.visualizar")
    )
      throw new Falha("Acesso negado.", 403);
    if (req.method === "GET") {
      if (params.has("proximos")) return json(await proximos(id));
      if (params.has("publico"))
        return json(await opcoesPublico(id, grants, params.get("evento")));
      if (setores)
        return json({
          setores: await listarSetores(),
          grants: grants.filter(
            (g) => g === "*" || g.startsWith("rh.setores."),
          ),
        });
      const mes = z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
        .parse(params.get("mes") ?? hoje().slice(0, 7));
      return json(await consultar(id, grants, incorporado, mes));
    }
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      throw new Falha("Requisição inválida.");
    const body = await req.json();
    if (setores) return json(await salvarSetor(id, body));
    const evento = ["criar", "editar", "cancelar"].includes(body?.acao);
    if (!evento && incorporado) throw new Falha("Use sua própria conta.", 403);
    const result = evento
      ? await publicar(id, body)
      : await preferencia(id, body);
    return json(result);
  } catch (e) {
    if (e instanceof Falha)
      return json({ mensagem: e.message }, { status: e.status });
    if (e instanceof z.ZodError)
      return json(
        { mensagem: "Confira os campos, o período, o público e o link HTTPS." },
        { status: 400 },
      );
    if (
      e &&
      typeof e === "object" &&
      "code" in e &&
      ["P2025", "P2002"].includes(String(e.code))
    )
      return json(
        {
          mensagem:
            e.code === "P2002"
              ? "Nome já cadastrado."
              : "O registro mudou. Atualize a página.",
        },
        { status: 409 },
      );
    return privateApiError(e);
  }
}
export const GET = handle,
  POST = handle;
