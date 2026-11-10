import test from "node:test";
import assert from "node:assert/strict";
import { ensureDocker } from "./start.mjs";

test("running Docker is reused without launching Desktop", async () => {
  const calls = [];
  await ensureDocker({
    run: (...args) => {
      calls.push(args);
      return { status: 0 };
    },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "docker");
});
test("stopped Windows Docker starts hidden and waits for readiness", async () => {
  const calls = [];
  let checks = 0;
  await ensureDocker({
    platform: "win32",
    exists: () => true,
    pause: async () => {},
    run: (command, args) => {
      calls.push([command, args]);
      return { status: command === "docker" && checks++ === 0 ? 1 : 0 };
    },
  });
  assert.equal(calls[1][0], "powershell.exe");
  assert.match(calls[1][1].at(-1), /WindowStyle Hidden/);
  assert.equal(calls[2][0], "docker");
});
test("unavailable Docker fails after bounded wait", async () => {
  await assert.rejects(
    ensureDocker({
      platform: "win32",
      exists: () => true,
      attempts: 2,
      pause: async () => {},
      run: (command) => ({ status: command === "docker" ? 1 : 0 }),
    }),
    /não ficou disponível/,
  );
});
