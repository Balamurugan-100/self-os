import { NextRequest } from "next/server";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
}

export async function getSessionUser(request: NextRequest): Promise<SessionUser | null> {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  if (!baseUrl) {
    throw new Error("NEON_AUTH_BASE_URL is not set");
  }

  const headers = new Headers();
  const cookie = request.headers.get("cookie");
  const authorization = request.headers.get("authorization");
  if (!cookie && !authorization) return null;

  if (cookie) headers.set("cookie", cookie);
  if (authorization) headers.set("authorization", authorization);
  headers.set("origin", request.nextUrl.origin);

  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/get-session`, {
    headers,
    cache: "no-store",
  });

  if (!response.ok) return null;
  const data = await response.json();
  if (!data?.user?.id) return null;

  return {
    id: String(data.user.id),
    name: String(data.user.name ?? ""),
    email: String(data.user.email ?? ""),
  };
}
