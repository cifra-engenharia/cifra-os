import { z } from "zod";
import { requireAllPermissions } from "@/modules/auth/authorization/authorization.server";
import { createAdminCorrelation } from "@/modules/admin/correlation";
import {
  ViaCepGateway,
  ViaCepUnavailableError,
} from "@/modules/rh/funcionarios/viacep.gateway";
import { repo } from "@/modules/enderecos/runtime";
import { comando, permissoes, ErroEndereco } from "@/modules/enderecos/service";

export async function GET(req: Request) {
  const c = createAdminCorrelation("enderecos.buscar");
  try {
    await requireAllPermissions(permissoes("salvar"));
    const params = new URL(req.url).searchParams;
    const tipo = z
      .enum(["clientes", "contratos", "cep"])
      .parse(params.get("tipo"));
    const termo = z.string().trim().max(160).parse(params.get("q"));
    if (tipo === "cep")
      return c.json(
        await new ViaCepGateway().findAddress(
          z
            .string()
            .regex(/^\d{8}$/)
            .parse(termo),
          true,
        ),
      );
    return c.json(await repo.buscar(tipo, termo));
  } catch (e) {
    if (e instanceof ViaCepUnavailableError) return c.error(e.message, 503);
    return c.privateError(e);
  }
}
export async function POST(req: Request) {
  const c = createAdminCorrelation("enderecos.gravar");
  try {
    const body = await req.json();
    const acao = z
      .enum(["salvar", "ativar", "inativar", "excluir"])
      .parse(body?.acao);
    const user = await requireAllPermissions(permissoes(acao));
    const dados = comando.parse(body);
    return c.json(await repo.gravar(dados, user.usuarioId, c.correlationId));
  } catch (e) {
    if (e instanceof ErroEndereco) return c.error(e.message, e.status);
    if (e instanceof z.ZodError)
      return c.error(e.issues.map((i) => i.message).join(" "), 400);
    if (e instanceof SyntaxError) return c.error("Dados inválidos.", 400);
    return c.privateError(e);
  }
}
