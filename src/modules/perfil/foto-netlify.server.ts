import "server-only";
import { get } from "node:https";
import { Readable } from "node:stream";

// O fetch instrumentado pelo Next inclui a URL (com CPF) nos rastros.
// https.get não segue redirecionamentos nem herda cookies do navegador.
export function consultarAcervo(
  url: URL,
  signal: AbortSignal,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    get(url, { signal }, (res) => {
      if (res.statusCode !== 200) {
        res.destroy();
        resolve(new Response(null, { status: res.statusCode ?? 502 }));
        return;
      }
      const headers = new Headers();
      for (const key of ["content-type", "content-length"]) {
        const valor = res.headers[key];
        if (typeof valor === "string") headers.set(key, valor);
      }
      resolve(
        new Response(Readable.toWeb(res) as ReadableStream<Uint8Array>, {
          headers,
        }),
      );
    }).on("error", reject);
  });
}
