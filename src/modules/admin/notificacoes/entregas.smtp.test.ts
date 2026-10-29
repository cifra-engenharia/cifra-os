import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  send: vi.fn(),
  close: vi.fn(),
  connect: vi.fn(),
}));
vi.mock("nodemailer", () => ({ createTransport: mocks.create }));
vi.mock("node:tls", () => ({
  connect: mocks.connect,
  default: { connect: mocks.connect },
}));
import { classificarErroSMTP, NodemailerEmailTransport } from "./entregas.smtp";

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});
describe("transporte SMTP", () => {
  it.each([
    [{ responseCode: 451, command: "DATA" }, "TEMPORARIA"],
    [{ responseCode: 550, command: "RCPT TO" }, "DEFINITIVA"],
    [{ code: "ETIMEDOUT", message: "senha=privada" }, "INCERTA"],
    [{ code: "ECONNECTION" }, "INCERTA"],
    [{ responseCode: 250 }, "INCERTA"],
  ])("classifica sem propagar resposta ou erro bruto", (error, expected) => {
    expect(classificarErroSMTP(error)).toBe(expected);
  });
  it("encerra efetivamente o socket após 10s mesmo sem retorno do provedor", async () => {
    vi.useFakeTimers();
    const socket = Object.assign(new EventEmitter(), { destroy: vi.fn() });
    mocks.connect.mockReturnValue(socket);
    let options: { getSocket: (o: object, cb: () => void) => void };
    mocks.create.mockImplementation((opts) => {
      options = opts;
      return { sendMail: mocks.send, close: mocks.close };
    });
    mocks.send.mockImplementation(() => {
      options.getSocket({}, () => {});
      return new Promise(() => {});
    });
    const service = new NodemailerEmailTransport(
      {
        host: "smtp.example.test",
        user: "smtp@example.test",
        pass: "sintetica",
        from: "smtp@example.test",
      },
      "https://app.example.test",
    );
    const result = service.enviar({
      id: "id",
      execucaoId: "token",
      email: "capturado@example.test",
      titulo: "Aviso",
      conteudo: "Texto",
    });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await result).toBe("INCERTA");
    expect(socket.destroy).toHaveBeenCalledOnce();
    expect(mocks.close).toHaveBeenCalledOnce();
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        port: 465,
        secure: true,
        pool: false,
        logger: false,
        debug: false,
        tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" },
      }),
    );
    expect(mocks.send).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "Texto",
        to: { address: "capturado@example.test", name: "" },
        envelope: { from: "smtp@example.test", to: ["capturado@example.test"] },
      }),
    );
    // A late TLS connection must not begin a message after the deadline.
    socket.emit("secureConnect");
    expect(mocks.send).toHaveBeenCalledOnce();
  });
  it("sucesso significa aceitação e descarta a resposta textual do SMTP", async () => {
    mocks.create.mockReturnValue({ sendMail: mocks.send, close: mocks.close });
    mocks.send.mockResolvedValue({
      accepted: ["capturado@example.test"],
      rejected: [],
      response: "250 resposta-bruta",
    });
    const transport = new NodemailerEmailTransport(
      {
        host: "smtp.example.test",
        user: "smtp@example.test",
        pass: "sintetica",
        from: "smtp@example.test",
      },
      "https://app.example.test",
    );
    expect(
      await transport.enviar({
        id: "id",
        execucaoId: "token",
        email: "capturado@example.test",
        titulo: "Aviso",
        conteudo: "Texto",
      }),
    ).toBe("ACEITA");
    const message = mocks.send.mock.calls[0][0];
    expect(message.text).toBe("Texto");
    expect(message.html).toContain("Acessar o CIFRA OS");
    expect(message.html).toContain('href="https://app.example.test/"');
    expect(message.attachments).toHaveLength(1);
    const logo = message.attachments[0];
    expect(logo).toMatchObject({
      contentType: "image/png",
      contentDisposition: "inline",
    });
    expect(Buffer.isBuffer(logo.content)).toBe(true);
    expect(logo.content.subarray(0, 8)).toEqual(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    );
    expect(message.html).toContain(`cid:${logo.cid}`);

    // Compose the real MIME locally, without opening an SMTP connection.
    const nodemailer =
      await vi.importActual<typeof import("nodemailer")>("nodemailer");
    const composer = nodemailer.createTransport({
      streamTransport: true,
      buffer: true,
    });
    const composed = await composer.sendMail(message);
    const mime = composed.message.toString();
    expect(mime).toContain("Content-Type: multipart/alternative;");
    expect(mime).toContain("Content-Type: multipart/related;");
    expect(mime).toContain("Content-Type: text/plain; charset=utf-8");
    expect(mime).toContain("Content-Type: text/html; charset=utf-8");
    expect(mime).toContain(`Content-ID: <${logo.cid}>`);
    expect(mime).toContain(
      "Content-Disposition: inline; filename=cifra-os.png",
    );
    composer.close();
  });
});
