import type { SenhaRepository } from "./senha.repository";
import type { SupabasePerfilAuthGateway } from "./perfil.auth.gateway";
import { senhaSchema } from "./perfil.schemas";
import type { PerfilContext } from "./perfil.service";
import { PerfilError } from "./perfil.errors";
export class SenhaService {
  constructor(
    private repo: Pick<
      SenhaRepository,
      "consultar" | "reservar" | "finalizar" | "usuario"
    >,
    private auth: SupabasePerfilAuthGateway,
    private policy: { validatePassword(s: string): Promise<void> },
  ) {}
  async executar(ctx: PerfilContext, body?: unknown) {
    if (ctx.tipoUsuario !== "REGULAR") throw new PerfilError("CONTA_ADMIN");
    if (ctx.incorporado) throw new PerfilError("SENHA_BLOQUEADA_INCORPORACAO");
    const { usuarioId } = ctx;
    if (body === undefined) return this.repo.consultar(usuarioId);
    const { operacaoId: id, senhaAtual, senhaNova } = senhaSchema.parse(body);
    const anterior = await this.repo.consultar(usuarioId, id);
    if (anterior) return anterior;
    const user = await this.repo.usuario(usuarioId);
    if (!user) throw new PerfilError("NAO_ENCONTRADO");
    try {
      await this.policy.validatePassword(senhaNova);
    } catch {
      throw new PerfilError("SENHA_NOVA_INVALIDA");
    }
    if (
      !(await this.auth.verifyCurrentPassword(
        user.authUserId,
        user.email,
        senhaAtual,
      ))
    )
      throw new PerfilError("SENHA_ATUAL_INVALIDA");
    const op = { usuarioId, id };
    if (!(await this.repo.reservar(op)))
      return (await this.repo.consultar(usuarioId, id)) ?? "CONFLITO";
    const estado = await this.auth
      .updatePassword(user.authUserId, senhaAtual, senhaNova)
      .catch(() => "INCERTA");
    for (let i = 0; i < 2; i++) {
      try {
        return await this.repo.finalizar(op, estado);
      } catch {
        /* Só repetir a confirmação local. */
      }
    }
    return estado === "CONCLUIDA" ? "REGISTRO_PENDENTE" : "INCERTA";
  }
}
