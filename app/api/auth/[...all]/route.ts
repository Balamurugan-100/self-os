import { NextRequest, NextResponse } from "next/server";

function rewriteSetCookie(cookie: string, isHttpLocal: boolean): string {
  // Strip Domain so the browser stores the cookie first-party on our app host.
  let out = cookie.replace(/;\s*Domain=[^;]*/gi, "");
  const isSecurePrefixed = /^\s*__(Secure|Host)-/i.test(cookie);
  if (isHttpLocal) {
    out = out
      .replace(/;\s*Partitioned/gi, "")
      .replace(/;\s*SameSite=None/gi, "; SameSite=Lax");
    if (!isSecurePrefixed) {
      out = out.replace(/;\s*Secure/gi, "");
    }
  }
  return out;
}

async function proxyToNeonAuth(
  request: NextRequest,
  context: { params: Promise<{ all: string[] }> }
) {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  if (!baseUrl) {
    return NextResponse.json({ message: "NEON_AUTH_BASE_URL is not set" }, { status: 503 });
  }

  const { all } = await context.params;
  const targetUrl = new URL(`${baseUrl.replace(/\/$/, "")}/${all.join("/")}`);
  targetUrl.search = request.nextUrl.search;

  const headers = new Headers();
  for (const name of ["content-type", "cookie", "authorization", "accept", "origin", "x-requested-with"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (!headers.has("origin")) {
    headers.set("origin", request.nextUrl.origin);
  }

  const method = request.method.toUpperCase();
  const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer();

  const upstream = await fetch(targetUrl, {
    method,
    headers,
    body,
    redirect: "manual",
  });

  const responseHeaders = new Headers();
  for (const name of ["content-type", "location", "set-auth-token", "cache-control"]) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }

  const isHttpLocal = request.nextUrl.protocol === "http:";
  const setCookies = upstream.headers.getSetCookie();
  for (const cookie of setCookies) {
    responseHeaders.append("set-cookie", rewriteSetCookie(cookie, isHttpLocal));
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

export const GET = proxyToNeonAuth;
export const POST = proxyToNeonAuth;
export const PUT = proxyToNeonAuth;
export const PATCH = proxyToNeonAuth;
export const DELETE = proxyToNeonAuth;
