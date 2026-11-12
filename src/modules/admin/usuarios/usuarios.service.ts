import { AuditoriaRetencaoService } from "../auditoria/retencao.service";
import type {
  UsuarioDetailResult,
  UsuarioListResult,
  UsuarioReferenceData,
  UsuarioRepository,
} from "./usuarios.repository";
import {
  USUARIO_PAGE_SIZE,
  usuarioListSchema,
  type UsuarioListInput,
} from "./usuarios.schemas";

export class UsuarioService {
  constructor(private readonly repository: UsuarioRepository) {}

  async list(input: unknown): Promise<
    UsuarioListResult & {
      pagina: number;
      totalPages: number;
      filters: UsuarioListInput;
    }
  > {
    const filters = usuarioListSchema.parse(input);
    const result = await this.repository.list({
      ...filters,
      pageSize: USUARIO_PAGE_SIZE,
    });
    const totalPages = Math.max(1, Math.ceil(result.total / USUARIO_PAGE_SIZE));
    if (filters.pagina > totalPages && result.total > 0)
      return this.list({ ...filters, pagina: totalPages });
    return { ...result, pagina: filters.pagina, totalPages, filters };
  }

  references(): Promise<UsuarioReferenceData> {
    return this.repository.references();
  }

  async detail(id: string): Promise<UsuarioDetailResult | null> {
    const snapshot = await this.repository.findDetail(id);
    if (!snapshot) return null;
    const { retencaoHistory, ...result } = snapshot;
    const retention = new AuditoriaRetencaoService(retencaoHistory);
    const now = new Date();
    return {
      ...result,
      historico: result.historico.map((event) =>
        retention.classify(event, now),
      ),
    };
  }
}
