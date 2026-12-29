import "server-only";
import { consultarAcervo } from "./foto-netlify.server";
import { prisma } from "@/core/database/prisma";
import { buscarPerfilFoto } from "./foto.repository";

const limite = 2 * 1024 * 1024;
const capacidade = 32 * 1024 * 1024;
const umaHora = 3_600_000;
type Foto = { type: string; bytes: Uint8Array<ArrayBuffer> };
const fotos = new Map<string, { foto: Foto; expira: number }>();
let ocupado = 0;

function remover(chave: string) {
  const entrada = fotos.get(chave);
  if (entrada) {
    ocupado -= entrada.foto.bytes.length;
    fotos.delete(chave);
  }
}

function guardar(chave: string, foto: Foto) {
  remover(chave);
  for (const antiga of fotos.keys()) {
    if (ocupado + foto.bytes.length <= capacidade) break;
    remover(antiga);
  }
  fotos.set(chave, { foto, expira: Date.now() + umaHora });
  ocupado += foto.bytes.length;
}

async function validar(res: Response): Promise<Foto | null> {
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
    type === "image/jpeg" ? [255, 216, 255] : [137, 80, 78, 71, 13, 10, 26, 10];
  if (!signature.every((b, i) => bytes[i] === b)) return null;
  return { type, bytes };
}

async function buscarNetlify(chave: string, cpf: string) {
  const entrada = fotos.get(chave);
  if (entrada && entrada.expira > Date.now()) {
    // Atualiza a ordem de uso sem renovar a validade.
    fotos.delete(chave);
    fotos.set(chave, entrada);
    return entrada.foto;
  }
  remover(chave);
  const signal = AbortSignal.timeout(4000);
  for (const extensao of ["jpeg", "jpg", "png"]) {
    const url = new URL(
      "https://intranet-cifra.netlify.app/funcionarios/" + cpf + "." + extensao,
    );
    const res = await consultarAcervo(url, signal);
    if (!res.ok && res.status !== 404) {
      await res.body?.cancel();
      console.warn("Foto RH: falha HTTP na origem");
      return null;
    }
    const foto = await validar(res);
    if (foto) {
      guardar(chave, foto);
      return foto;
    }
  }
  return null;
}

export async function obterFoto(
  id: string,
  executor: string,
  podeListar: () => Promise<boolean>,
) {
  const origem = process.env.FOTOS_RH_ORIGEM;
  const base = process.env.FOTOS_RH_URL;
  const token = process.env.FOTOS_RH_TOKEN;
  if (origem && origem !== "netlify") return null;
  if (!origem && (!base || !token)) return null;
  const alvo = await buscarPerfilFoto(prisma, id, origem === "netlify");
  if (
    !alvo?.exibirFoto ||
    !alvo.funcionarioId ||
    alvo.tipoUsuario !== "REGULAR"
  )
    return null;
  if (id !== executor && alvo.status !== "ATIVO" && !(await podeListar()))
    return null;
  try {
    if (origem === "netlify") {
      const pessoa = alvo.funcionario;
      if (!pessoa || !/^[0-9]{11}$/.test(pessoa.cpf)) return null;
      return await buscarNetlify(
        alvo.funcionarioId + ":" + pessoa.updatedAt.getTime(),
        pessoa.cpf,
      );
    }
    if (!base || !token) return null;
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
    return await validar(res);
  } catch {
    // Erros do transporte podem incluir o CPF na URL.
    console.warn("Foto RH: falha de transporte ou leitura");
    return null;
  }
}
