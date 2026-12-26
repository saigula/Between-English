import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../../tools/cloudflare-worker.mjs";

const url = "https://between.saigula.com/assets/audio/listening/c01-01.mp3";
const source = "0123456789";
const env = {
  ASSETS: {
    fetch(request) {
      return new Response(request.method === "HEAD" ? null : source, {
        headers: {
          "Content-Type": "audio/mpeg",
          "Content-Length": String(source.length),
          ETag: '"current"',
        },
      });
    },
  },
};

test("Cloudflare audio serves bounded, open-ended and suffix ranges", async () => {
  const cases = [
    ["bytes=2-5", "2345", "bytes 2-5/10"],
    ["bytes=7-", "789", "bytes 7-9/10"],
    ["bytes=-2", "89", "bytes 8-9/10"],
    ["bytes=8-99", "89", "bytes 8-9/10"],
  ];
  for (const [range, body, contentRange] of cases) {
    const response = await worker.fetch(
      new Request(url, { headers: { range } }),
      env,
    );
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("Content-Range"), contentRange);
    assert.equal(response.headers.get("Content-Length"), String(body.length));
    assert.equal(response.headers.get("Accept-Ranges"), "bytes");
    assert.equal(await response.text(), body);
  }
});

test("Cloudflare audio rejects unsatisfiable ranges and honors If-Range", async () => {
  const request = (headers, method = "GET") =>
    new Request(url, { headers, method });
  for (const range of ["bytes=10-", "bytes=-0", "bytes=8-1"]) {
    const response = await worker.fetch(request({ range }), env);
    assert.equal(response.status, 416);
    assert.equal(response.headers.get("Content-Range"), "bytes */10");
    assert.equal(await response.text(), "");
  }
  const range = "bytes=0-1";
  const stale = await worker.fetch(
    request({ range, "If-Range": '"stale"' }),
    env,
  );
  assert.equal(stale.status, 200);
  assert.equal(await stale.text(), source);
  const current = await worker.fetch(
    request({ range, "If-Range": '"current"' }),
    env,
  );
  assert.equal(current.status, 206);
  assert.equal(await current.text(), "01");
  const head = await worker.fetch(request({ range }, "HEAD"), env);
  assert.equal(head.headers.get("Accept-Ranges"), "bytes");
  assert.equal(await head.text(), "");
});

test("Cloudflare audio streams range slices and cancels upstream early", async () => {
  const chunks = [
    "0123",
    "4567",
    "89ab",
    "cdef",
    "ghij",
    "klmn",
    "opqr",
    "stuv",
  ].map((s) => new TextEncoder().encode(s));
  let pulls = 0;
  let cancelled = false;
  const streamEnv = {
    ASSETS: {
      fetch() {
        let idx = 0;
        const body = new ReadableStream({
          pull(controller) {
            pulls++;
            if (idx < chunks.length) controller.enqueue(chunks[idx++]);
            else controller.close();
          },
          cancel() {
            cancelled = true;
          },
        });
        return new Response(body, {
          headers: {
            "Content-Type": "audio/mpeg",
            "Content-Length": "32",
            ETag: '"streamed"',
          },
        });
      },
    },
  };
  const response = await worker.fetch(
    new Request(url, { headers: { range: "bytes=2-5" } }),
    streamEnv,
  );
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("Content-Range"), "bytes 2-5/32");
  assert.equal(await response.text(), "2345");
  assert.equal(cancelled, true);
  assert(pulls < chunks.length, `expected early cancel, pulled ${pulls}`);
});
