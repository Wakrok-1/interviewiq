import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const MAX_KEYS = 5000;
const seen = new Map<string, { ends: number; count: number }>();

/** Counts in this server's memory. Used when the shared counter is not set up or not reachable. */
export function takeLocalTurn(key: string, limit: number, seconds: number, now = Date.now()): number {
  const entry = seen.get(key);
  if (!entry || now >= entry.ends) {
    if (seen.size >= MAX_KEYS) {
      for (const [old, value] of seen) if (now >= value.ends) seen.delete(old);
      if (seen.size >= MAX_KEYS) seen.clear();
    }
    seen.set(key, { ends: now + seconds * 1000, count: 1 });
    return 0;
  }
  if (entry.count >= limit) return Math.ceil((entry.ends - now) / 1000);
  entry.count += 1;
  return 0;
}

/**
 * Returns 0 when this is allowed, otherwise the seconds to wait. All copies of the server share
 * the count through Supabase. If that fails, people can still practise and memory counts instead.
 */
export async function takeTurn(key: string, limit: number, seconds: number): Promise<number> {
  const local = takeLocalTurn(key, limit, seconds);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (local > 0 || !url || !secret) return local;
  try {
    // Only a scrambled key is stored, so the database never holds an IP address
    const hidden = createHash("sha256").update(`${secret}:${key}`).digest("hex");
    const { data, error } = await createClient(url, secret, { auth: { persistSession: false } })
      .rpc("take_turn", { p_key: hidden, p_limit: limit, p_seconds: seconds })
      .abortSignal(AbortSignal.timeout(1500));
    if (error) throw error;
    return typeof data === "number" ? data : 0;
  } catch (error) {
    console.error("The shared counter did not answer", (error as Error).message);
    return local;
  }
}
