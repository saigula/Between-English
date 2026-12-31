import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import adsenseApex from "../../tools/adsense-apex.mjs";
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

test("adsense apex worker passes root through without redirecting", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
  let forwardedUrl = null;
  globalThis.fetch = async (request) => {
    forwardedUrl = request.url;
    return new Response("origin", { status: 200 });
  };

  const response = await adsenseApex.fetch(
    new Request("https://saigula.com/"),
    { ADSENSE_PUBLISHER_ID: "ca-pub-1200579139252226" },
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Location"), null);
  assert.equal(await response.text(), "origin");
  assert.equal(forwardedUrl, "https://saigula.com/");
});

test("adsense apex worker serves ads.txt and guards publisher id", async () => {
  const env = { ADSENSE_PUBLISHER_ID: "ca-pub-1200579139252226" };
  const expected =
    "google.com, pub-1200579139252226, DIRECT, f08c47fec0942fa0\n";

  for (const target of [
    "https://saigula.com/ads.txt",
    "https://saigula.com/ads.txt?check=1",
  ]) {
    const get = await adsenseApex.fetch(new Request(target), env);
    assert.equal(get.status, 200);
    assert.equal(get.headers.get("Content-Type"), "text/plain; charset=utf-8");
    assert.equal(get.headers.get("Cache-Control"), "no-cache");
    assert.equal(await get.text(), expected);

    const head = await adsenseApex.fetch(
      new Request(target, { method: "HEAD" }),
      env,
    );
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
  }

  for (const badEnv of [{}, { ADSENSE_PUBLISHER_ID: "invalid" }]) {
    const response = await adsenseApex.fetch(
      new Request("https://saigula.com/ads.txt"),
      badEnv,
    );
    assert.equal(response.status, 503);
  }
});

test("wrangler.adsense-apex.jsonc routes only ads.txt", () => {
  const config = readFileSync(
    new URL("../../wrangler.adsense-apex.jsonc", import.meta.url),
    "utf8",
  );
  assert.match(config, /"saigula\.com\/ads\.txt\*"/);
  assert.doesNotMatch(config, /"saigula\.com\/"/);
});
