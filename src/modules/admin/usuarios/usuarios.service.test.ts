import { describe, expect, it, vi } from "vitest";

import type { UsuarioRepository } from "./usuarios.repository";
import { UsuarioService } from "./usuarios.service";

describe("UsuarioService", () => {
  it("normaliza filtros combináveis e pagina resultados", async () => {
    const repository: UsuarioRepository = {
      list: vi.fn().mockResolvedValue({ items: [], total: 21 }),
      references: vi.fn(),
      findDetail: vi.fn(),
    };
    const service = new UsuarioService(repository);
    await expect(
      service.list({
        busca: "  ana@empresa.test ",
        status: "ATIVO",
        tipo: "REGULAR",
        pagina: "2",
      }),
    ).resolves.toMatchObject({ pagina: 2, totalPages: 3 });
    expect(repository.list).toHaveBeenCalledWith(
      expect.objectContaining({
        busca: "ana@empresa.test",
        status: "ATIVO",
        tipo: "REGULAR",
        pagina: 2,
        pageSize: 10,
      }),
    );
  });

  it("retorna a última página válida quando a solicitada não existe", async () => {
    const repository: UsuarioRepository = {
      list: vi.fn().mockResolvedValue({ items: [], total: 11 }),
      references: vi.fn(),
      findDetail: vi.fn(),
    };
    const result = await new UsuarioService(repository).list({ pagina: 9 });
    expect(result.pagina).toBe(2);
    expect(repository.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ pagina: 2 }),
    );
  });
});
