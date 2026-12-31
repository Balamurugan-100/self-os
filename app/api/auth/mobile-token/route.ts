import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  const cookie = request.headers.get("cookie");
  const authorization = request.headers.get("authorization");
  if (!cookie && !authorization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Mobile Bearer token check (for Flutter restoreSession)
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // If caller already has a Bearer token, return it directly
  const bearerMatch = authorization?.match(/^Bearer\s+(.+)$/i);
  if (bearerMatch?.[1]) {
    return NextResponse.json({ token: bearerMatch[1].trim(), user });
  }

  // Otherwise extract session token from Neon Auth using the browser cookie
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  if (!baseUrl) {
    return NextResponse.json({ error: "NEON_AUTH_BASE_URL is not set" }, { status: 503 });
  }

  const headers = new Headers();
  if (cookie) headers.set("cookie", cookie);
  headers.set("origin", request.nextUrl.origin);

  const upstream = await fetch(`${baseUrl.replace(/\/$/, "")}/get-session`, {
    headers,
    cache: "no-store",
  });

  if (!upstream.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const data = await upstream.json();
  const token = data?.session?.token ? String(data.session.token) : null;
  if (!token) {
    return NextResponse.json({ error: "No session token found" }, { status: 401 });
  }

  return NextResponse.json({ token, user });
}
