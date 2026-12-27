import { NextRequest, NextResponse } from "next/server";

const WINDOW_MS = 10 * 60 * 1000;
export const MAX_PER_WINDOW = 40;
const MAX_VISITORS = 5000;

const seen = new Map<string, { start: number; count: number }>();

/**
 * Counts requests per visitor in this server's memory. Vercel can run several
 * servers at once, so this slows down abuse but is not an exact limit.
 * Returns the seconds to wait, or 0 when the request is allowed.
 */
export function takeTurn(visitor: string, now = Date.now()): number {
  const entry = seen.get(visitor);
  if (!entry || now - entry.start >= WINDOW_MS) {
    if (seen.size >= MAX_VISITORS) {
      for (const [key, value] of seen) {
        if (now - value.start >= WINDOW_MS) seen.delete(key);
      }
      if (seen.size >= MAX_VISITORS) seen.clear();
    }
    seen.set(visitor, { start: now, count: 1 });
    return 0;
  }
  if (entry.count >= MAX_PER_WINDOW) {
    return Math.ceil((entry.start + WINDOW_MS - now) / 1000);
  }
  entry.count += 1;
  return 0;
}

export function apiError(message: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error: message }, { status, headers });
}

/** Returns an error response when the request should be refused, otherwise null. */
export function guard(req: NextRequest, route: string) {
  const origin = req.headers.get("origin");
  let sameSite = false;
  try {
    sameSite = !!origin && new URL(origin).host === req.headers.get("host");
  } catch {
    // An Origin like "null" is not a web address.
  }
  if (!sameSite) return apiError("Open InterviewIQ to use this.", 403);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const wait = takeTurn(`${route}:${ip}`);
  if (wait > 0) {
    const minutes = Math.ceil(wait / 60);
    return apiError(
      `You have sent a lot of answers. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      429,
      { "Retry-After": String(wait) }
    );
  }
  return null;
}

/** Turns a failed Groq call into a safe message. Details stay in the server log. */
export async function groqError(res: Response, what: string) {
  console.error(`Groq ${what} failed`, res.status, (await res.text().catch(() => "")).slice(0, 500));
  if (res.status === 429) {
    return apiError("The AI is busy right now. Wait a minute and try again.", 503);
  }
  return apiError(`The ${what} did not work. Try again.`, 502);
}
