import { NextRequest, NextResponse } from "next/server";
import { takeTurn } from "./limits";

const WINDOW_SECONDS = 10 * 60;
export const MAX_PER_WINDOW = 40;

export function apiError(message: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error: message }, { status, headers });
}

/** Returns an error response when the request should be refused, otherwise null. */
export async function guard(req: NextRequest, route: string) {
  const origin = req.headers.get("origin");
  let sameSite = false;
  try {
    sameSite = !!origin && new URL(origin).host === req.headers.get("host");
  } catch {
    // An Origin like "null" is not a web address.
  }
  if (!sameSite) return apiError("Open InterviewIQ to use this.", 403);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const wait = await takeTurn(`${route}:${ip}`, MAX_PER_WINDOW, WINDOW_SECONDS);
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
