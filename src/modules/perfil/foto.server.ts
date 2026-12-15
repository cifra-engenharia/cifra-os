import "server-only";
import { prisma } from "@/core/database/prisma";
const limite = 2 * 1024 * 1024;
export async function obterFoto(
  id: string,
  executor: string,
  podeListar: () => Promise<boolean>,
) {
  const base = process.env.FOTOS_RH_URL;
  const token = process.env.FOTOS_RH_TOKEN;
  if (!base || !token) return null;
  const alvo = await prisma.usuario.findUnique({
    where: { id },
    select: {
      exibirFoto: true,
      funcionarioId: true,
      tipoUsuario: true,
      status: true,
    },
  });
  if (
    !alvo?.exibirFoto ||
    !alvo.funcionarioId ||
    alvo.tipoUsuario !== "REGULAR"
  )
    return null;
  if (id !== executor && alvo.status !== "ATIVO" && !(await podeListar()))
    return null;
  try {
    const url = new URL(base);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      return null;
    url.pathname = url.pathname.replace(/\/+$/, "") + "/" + alvo.funcionarioId;
    const res = await fetch(url, {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    const type = res.headers.get("content-type");
    if (
      !res.ok ||
      !(type === "image/jpeg" || type === "image/png") ||
      Number(res.headers.get("content-length")) > limite
    ) {
      await res.body?.cancel();
      return null;
    }
    const reader = res.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limite) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const signature =
      type === "image/jpeg"
        ? [255, 216, 255]
        : [137, 80, 78, 71, 13, 10, 26, 10];
    if (!signature.every((b, i) => bytes[i] === b)) return null;
    return { type, bytes };
  } catch {
    return null;
  }
}
