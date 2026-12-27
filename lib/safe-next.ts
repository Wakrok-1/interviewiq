/** Where to go after login. Only paths inside this site are allowed. */
export function safeNext(next: string | null, fallback = "/questions"): string {
  if (!next || !next.startsWith("/")) return fallback;
  // "//evil.example" and "/\evil.example" are read by browsers as another site.
  const base = "https://site.invalid";
  try {
    const url = new URL(next, base);
    if (url.origin !== base) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
