import { NextRequest, NextResponse } from "next/server";

const BACKEND_ORIGIN = (process.env.BACKEND_URL || "http://127.0.0.1:8001").replace(/\/+$/, "");

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const rawPathname = request.nextUrl.pathname;
  const hasTrailingSlash = rawPathname.endsWith("/");
  const safeSegments = path.map((segment) => encodeURIComponent(segment)).join("/");
  const targetUrl = new URL(
    `${BACKEND_ORIGIN}/api/${safeSegments}${hasTrailingSlash ? "/" : ""}${request.nextUrl.search}`
  );

  const forwardHeaders = new Headers();
  const contentType = request.headers.get("content-type");
  const authorization = request.headers.get("authorization");
  const accept = request.headers.get("accept");

  if (contentType) forwardHeaders.set("content-type", contentType);
  if (authorization) forwardHeaders.set("authorization", authorization);
  if (accept) forwardHeaders.set("accept", accept);
  forwardHeaders.set("x-forwarded-host", request.headers.get("host") || "");

  const hasBody = !["GET", "HEAD"].includes(request.method);
  const body = hasBody ? await request.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers: forwardHeaders,
      body,
      cache: "no-store",
      redirect: "manual",
    });

    const responseHeaders = new Headers();
    const upstreamContentType = upstream.headers.get("content-type");
    const contentDisposition = upstream.headers.get("content-disposition");
    if (upstreamContentType) responseHeaders.set("content-type", upstreamContentType);
    if (contentDisposition) responseHeaders.set("content-disposition", contentDisposition);
    responseHeaders.set("cache-control", "no-store");

    const payload = await upstream.arrayBuffer();
    return new NextResponse(payload, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upstream API unreachable";
    return NextResponse.json(
      { error: "backend_unavailable", detail: message },
      { status: 502 }
    );
  }
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
