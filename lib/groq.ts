import { apiError } from "./api-guard";

type Message = { role: "system" | "user"; content: string };

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Asks the AI for JSON and checks it with `read`. Tries once more when the AI is busy, fails or
 * sends something unreadable. Returns the value, or a response that is safe to show.
 */
export async function askJson<T>(system: string, input: unknown, read: (raw: unknown) => T | null): Promise<T | Response> {
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    console.error("GROQ_API_KEY is not set");
    return apiError("The AI is not set up on this site yet.", 503);
  }
  const messages: Message[] = [
    { role: "system", content: system },
    { role: "user", content: JSON.stringify(input) },
  ];

  let problem = apiError("The AI took too long to answer. Try again.", 504);
  for (const lastTry of [false, true]) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          messages,
          temperature: 0.3,
          response_format: { type: "json_object" },
        }),
        signal: AbortSignal.timeout(25_000),
      });
      if (res.ok) {
        const data = await res.json();
        const value = read(parse(data?.choices?.[0]?.message?.content));
        if (value !== null) return value;
        console.error("The AI sent back an unreadable result");
        problem = apiError("The AI sent back an unreadable result. Try again.", 502);
        continue;
      }
      console.error("Groq failed", res.status, (await res.text().catch(() => "")).slice(0, 500));
      if (res.status !== 429) {
        problem = apiError("The AI did not answer. Try again.", 502);
        if (res.status < 500 && res.status !== 400) return problem;
        continue;
      }
      problem = apiError("The AI is busy right now. Wait a minute and try again.", 503);
      const seconds = Number(res.headers.get("retry-after")) || 2;
      if (lastTry || seconds > 8) return problem;
      await wait(seconds * 1000);
    } catch (error) {
      console.error("Groq request failed", error);
      problem = apiError("The AI took too long to answer. Try again.", 504);
    }
  }
  return problem;
}

function parse(text: unknown): unknown {
  try {
    return typeof text === "string" ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}
