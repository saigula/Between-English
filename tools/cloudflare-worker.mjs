function sliceStream(source, start, end) {
  let offset = 0;
  let reader = null;
  return new ReadableStream({
    async pull(controller) {
      if (!reader) reader = source.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          return;
        }
        const chunkStart = offset;
        const chunkEnd = offset + value.byteLength;
        offset = chunkEnd;
        if (chunkEnd <= start) continue;
        const from = Math.max(0, start - chunkStart);
        const to = Math.min(value.byteLength, end - chunkStart + 1);
        if (to > from) controller.enqueue(value.subarray(from, to));
        if (chunkEnd > end) {
          await reader.cancel().catch(() => {});
          controller.close();
          return;
        }
        return;
      }
    },
    cancel(reason) {
      return reader ? reader.cancel(reason) : source.cancel(reason);
    },
  });
}

export default {
  async fetch(request, env) {
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 200 || !new URL(request.url).pathname.endsWith(".mp3"))
      return asset;

    const headers = new Headers(asset.headers);
    headers.set("Accept-Ranges", "bytes");
    const range = /^bytes=(\d*)-(\d*)$/i.exec(
      request.headers.get("Range") || "",
    );
    const validator = request.headers.get("If-Range");
    const matches =
      validator === null ||
      (validator.startsWith('"') && validator === headers.get("ETag")) ||
      validator === headers.get("Last-Modified");
    if (
      request.method !== "GET" ||
      !range ||
      !(range[1] || range[2]) ||
      !matches
    )
      return new Response(asset.body, { status: asset.status, headers });

    const declaredLength = Number(headers.get("Content-Length"));
    const hasLength =
      Number.isSafeInteger(declaredLength) && declaredLength >= 0;
    let size = declaredLength;
    let buffered = null;
    if (!hasLength || !asset.body) {
      buffered = new Uint8Array(await asset.arrayBuffer());
      size = buffered.byteLength;
    }

    const start = range[1]
      ? Number(range[1])
      : Math.max(0, size - Number(range[2]));
    const end =
      range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;

    headers.delete("Content-Encoding");
    if (start > end || start >= size) {
      if (!buffered && asset.body) await asset.body.cancel().catch(() => {});
      headers.set("Content-Range", `bytes */${size}`);
      headers.set("Content-Length", "0");
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    const body = buffered
      ? buffered.subarray(start, end + 1)
      : sliceStream(asset.body, start, end);
    return new Response(body, { status: 206, headers });
  },
};
