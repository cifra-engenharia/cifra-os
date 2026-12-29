import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { expect, it, vi } from "vitest";
import { consultarAcervo } from "./foto-netlify.server";

const get = vi.hoisted(() => vi.fn());
vi.mock("node:https", () => ({ get, default: { get } }));
const url = new URL("https://example.test/01234567890.jpg");

function resposta(statusCode: number) {
  const res = Object.assign(Readable.from([Buffer.from([255, 216, 255])]), {
    statusCode,
    headers: {
      "content-type": "image/jpeg",
      "content-length": "3",
      "set-cookie": "privado",
      location: "https://example.test/outro",
    },
  });
  get.mockImplementationOnce((_url, _options, receber) => {
    receber(res);
    return new EventEmitter();
  });
  return res;
}

it("envia apenas o sinal de cancelamento e limita os cabeçalhos de resposta", async () => {
  resposta(200);
  const signal = AbortSignal.timeout(4000);
  const foto = await consultarAcervo(url, signal);
  expect(get).toHaveBeenCalledWith(url, { signal }, expect.any(Function));
  expect(Object.fromEntries(foto.headers)).toEqual({
    "content-type": "image/jpeg",
    "content-length": "3",
  });
  expect(new Uint8Array(await foto.arrayBuffer())).toEqual(
    new Uint8Array([255, 216, 255]),
  );
});

it("descarta redirecionamentos sem consultar outra URL", async () => {
  get.mockClear();
  const res = resposta(302);
  const foto = await consultarAcervo(url, AbortSignal.timeout(4000));
  expect(foto.status).toBe(302);
  expect(foto.body).toBeNull();
  expect(res.destroyed).toBe(true);
  expect(get).toHaveBeenCalledTimes(1);
});
