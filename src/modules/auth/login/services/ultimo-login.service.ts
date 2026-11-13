import "server-only";

export interface UltimoLoginRepository {
  registrar(usuarioId: string, instante: Date): Promise<void>;
}

/** Dado informativo: falhas não revogam um acesso já autorizado. */
export class RegistrarUltimoLoginService {
  constructor(
    private readonly repository: UltimoLoginRepository,
    private readonly diagnose: () => void | Promise<void>,
  ) {}

  async execute(usuarioId: string): Promise<void> {
    try {
      await this.repository.registrar(usuarioId, new Date());
    } catch {
      try {
        // Não encaminhar erro bruto, identidade ou credencial ao diagnóstico.
        await this.diagnose();
      } catch {
        // A indisponibilidade do diagnóstico também não impede o login.
      }
    }
  }
}
