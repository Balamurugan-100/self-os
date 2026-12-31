import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { getSql } from "./db";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
}

const CACHE_TTL_MS = 30_000;
const sessionCache = new Map<string, { user: SessionUser; expiresAt: number }>();

function cacheUser(cacheKey: string, user: SessionUser, now: number) {
  sessionCache.set(cacheKey, { user, expiresAt: now + CACHE_TTL_MS });
  if (sessionCache.size > 200) {
    for (const [k, v] of sessionCache) {
      if (v.expiresAt <= now) sessionCache.delete(k);
    }
  }
}

export async function getSessionUser(request: NextRequest): Promise<SessionUser | null> {
  const cookie = request.headers.get("cookie");
  const authorization = request.headers.get("authorization");
  if (!cookie && !authorization) return null;

  const cacheKey = createHash("sha256")
    .update(`${authorization ?? ""}|${cookie ?? ""}`)
    .digest("hex");
  const now = Date.now();
  const cached = sessionCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }

  // Fast direct DB check for mobile Bearer tokens against neon_auth.session
  const bearerMatch = authorization?.match(/^Bearer\s+(.+)$/i);
  if (bearerMatch?.[1] && process.env.DATABASE_URL) {
    const token = bearerMatch[1].trim();
    const sql = getSql();
    const rows = await sql`
      SELECT u.id, u.name, u.email
      FROM neon_auth.session s
      JOIN neon_auth."user" u ON u.id = s."userId"
      WHERE s.token = ${token} AND s."expiresAt" > NOW()
      LIMIT 1
    `;
    if (rows.length > 0) {
      const user: SessionUser = {
        id: String(rows[0].id),
        name: String(rows[0].name ?? ""),
        email: String(rows[0].email ?? ""),
      };
      cacheUser(cacheKey, user, now);
      return user;
    }
    if (!cookie) return null;
  }

  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  if (!baseUrl) {
    throw new Error("NEON_AUTH_BASE_URL is not set");
  }

  const headers = new Headers();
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

  const user: SessionUser = {
    id: String(data.user.id),
    name: String(data.user.name ?? ""),
    email: String(data.user.email ?? ""),
  };

  cacheUser(cacheKey, user, now);
  return user;
}
