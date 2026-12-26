const siteHome = "https://between.saigula.com/";

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return fetch(request);
    }
    if (pathname === "/") {
      return new Response(null, {
        status: 302,
        headers: { Location: siteHome, "Cache-Control": "no-store" },
      });
    }
    if (pathname !== "/ads.txt") return fetch(request);

    const publisher = /^ca-(pub-[0-9]{16})$/.exec(
      env.ADSENSE_PUBLISHER_ID ?? "",
    );
    const headers = {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
    };
    if (!publisher) return new Response(null, { status: 503, headers });
    const record = `google.com, ${publisher[1]}, DIRECT, f08c47fec0942fa0\n`;
    return new Response(request.method === "HEAD" ? null : record, { headers });
  },
};
