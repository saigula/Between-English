import test from "node:test";
import assert from "node:assert/strict";
import { downloadFile } from "../../src/infrastructure/files.js";

function replaceGlobal(t, name, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else delete globalThis[name];
  });
}

test("native file export receives the exact recording bytes and filename", async (t) => {
  const blob = new Blob([new Uint8Array([0, 1, 255])], { type: "audio/mp4" });
  let received;
  replaceGlobal(t, "__betweenNative", {
    saveFile: async (file) => {
      received = file;
      return true;
    },
  });
  assert.equal(await downloadFile("first-take.m4a", blob), true);
  assert.equal(received.name, "first-take.m4a");
  assert.equal(received.blob, blob);
  assert.deepEqual(
    [...new Uint8Array(await received.blob.arrayBuffer())],
    [0, 1, 255],
  );
});

test("native export cancellation is not reported as a successful backup", async (t) => {
  replaceGlobal(t, "__betweenNative", {
    saveFile: async () => false,
  });
  assert.equal(
    await downloadFile("between-backup.json", new Blob(["{}"])),
    false,
  );
});

test("native export failure keeps source data and presents a retry message", async (t) => {
  const blob = new Blob(["unchanged"]);
  let notice;
  replaceGlobal(t, "__betweenNative", {
    saveFile: async () => {
      throw new Error("storage full");
    },
  });
  replaceGlobal(t, "alert", (message) => {
    notice = message;
  });
  assert.equal(await downloadFile("between-backup.json", blob), false);
  assert.equal(await blob.text(), "unchanged");
  assert.match(notice, /未能导出/);
});
