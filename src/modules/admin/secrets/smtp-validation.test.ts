import { EventEmitter } from "node:events";
import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  verify: vi.fn(),
  close: vi.fn(),
  connect: vi.fn(),
}));
vi.mock("nodemailer", () => ({ createTransport: mocks.create }));
vi.mock("node:tls", () => ({
  connect: mocks.connect,
  default: { connect: mocks.connect },
}));
import {
  authenticationRejected,
  validateSmtpPassword,
} from "./smtp-validation";
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});
const env = {
  NOTIFICACOES_SMTP_HOST: "smtp.example.test",
  NOTIFICACOES_SMTP_USER: "smtp@example.test",
};
it.each([
  [{ responseCode: 535, command: "AUTH PLAIN" }, true],
  [{ responseCode: 550, command: "RCPT TO" }, false],
  [{ responseCode: 454, command: "AUTH LOGIN" }, false],
  [{ responseCode: 535, command: "DATA" }, false],
])(
  "classifica autenticação sem confundir falhas de entrega",
  (error, result) => {
    expect(authenticationRejected(error)).toBe(result);
  },
);
it("verifica autenticação sem enviar e encerra transporte", async () => {
  mocks.create.mockReturnValue({ verify: mocks.verify, close: mocks.close });
  mocks.verify.mockResolvedValue(true);
  expect(await validateSmtpPassword("ficticia", env)).toBe("VALIDA");
  expect(mocks.create).toHaveBeenCalledWith(
    expect.objectContaining({
      forceAuth: true,
      logger: false,
      debug: false,
      secure: true,
    }),
  );
  expect(mocks.close).toHaveBeenCalledOnce();
});
it("encerra socket no prazo total, inclusive conexão TLS tardia", async () => {
  vi.useFakeTimers();
  const socket = Object.assign(new EventEmitter(), { destroy: vi.fn() });
  mocks.connect.mockReturnValue(socket);
  let getSocket: (o: object, cb: () => void) => void;
  mocks.create.mockImplementation((options) => {
    getSocket = options.getSocket;
    return { verify: mocks.verify, close: mocks.close };
  });
  mocks.verify.mockImplementation(() => {
    getSocket({}, vi.fn());
    return new Promise(() => {});
  });
  const result = validateSmtpPassword("ficticia", env);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(await result).toBe("INCONCLUSIVA");
  expect(socket.destroy).toHaveBeenCalled();
  expect(mocks.close).toHaveBeenCalledOnce();
  socket.emit("secureConnect");
  expect(mocks.verify).toHaveBeenCalledOnce();
});
