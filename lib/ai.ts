import { alertOwner } from "./alert";
import { apiError } from "./api-guard";

const GROQ = "https://api.groq.com/openai/v1";
const BUSY = () => apiError("The AI is busy right now. Wait a minute and try again.", 503);
const NOT_SET_UP = () => {
  console.error("GROQ_API_KEY is not set");
  return apiError("The AI is not set up on this site yet.", 503);
};

interface Model {
  url: string;
  key: string;
  model: string;
}

/** The main model first, then a smaller one at Groq, then another company if one is set up. */
function chatModels(key: string): Model[] {
  const { BACKUP_AI_URL, BACKUP_AI_KEY, BACKUP_AI_MODEL } = process.env;
  const list = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"].map((model) => ({ url: `${GROQ}/chat/completions`, key, model }));
  if (BACKUP_AI_URL && BACKUP_AI_KEY && BACKUP_AI_MODEL) {
    list.push({ url: BACKUP_AI_URL, key: BACKUP_AI_KEY, model: BACKUP_AI_MODEL });
  }
  return list;
}

/** Vercel stops a request after 60 seconds, so give up a little before that */
const TOTAL_MS = 52_000;
const ONE_TRY_MS = 22_000;

/**
 * Asks the AI for JSON and checks it with `read`. An unreadable answer is asked for once more,
 * and a model that fails is replaced by the next one. Returns the value, or a response that is
 * safe to show.
 */
export async function askJson<T>(system: string, input: unknown, read: (raw: unknown) => T | null): Promise<T | Response> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return NOT_SET_UP();
  const body = {
    messages: [
      { role: "system", content: system },
      { role: "user", content: JSON.stringify(input) },
    ],
    temperature: 0.3,
    response_format: { type: "json_object" },
  };

  const giveUpAt = Date.now() + TOTAL_MS;
  const [main, ...backups] = chatModels(key);
  const failed: string[] = [];
  let busy = false;

  for (const [i, { url, key, model }] of [main, main, ...backups].entries()) {
    // The second try of the main model is only for answers that came back unreadable
    if (i === 1 && !failed.at(-1)?.endsWith("unreadable")) continue;
    const left = giveUpAt - Date.now();
    if (left < 3000) break;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, ...body }),
        signal: AbortSignal.timeout(Math.min(left, ONE_TRY_MS)),
      });
      if (res.ok) {
        const data = await res.json();
        const value = read(parse(data?.choices?.[0]?.message?.content));
        if (value !== null) {
          if (i > 1) alertOwner("ai-backup", failed.join(", "));
          return value;
        }
        failed.push(`${model}: unreadable`);
      } else {
        busy ||= res.status === 429;
        failed.push(`${model}: ${res.status}`);
        console.error("AI failed", model, res.status, await reason(res));
      }
    } catch (error) {
      failed.push(`${model}: no answer`);
      console.error("AI did not answer", model, (error as Error).message);
    }
  }
  alertOwner("ai-down", failed.join(", "));
  return busy ? BUSY() : apiError("The AI did not answer. Try again in a minute.", 502);
}

/** Only the short code of an error. The full message can repeat what somebody said in their answer. */
async function reason(res: Response): Promise<string> {
  const { error } = await res.json().catch(() => ({}));
  const code = error?.code ?? error?.type;
  return typeof code === "string" ? code.slice(0, 60) : "no code";
}

function parse(text: unknown): unknown {
  try {
    // Some models put the JSON in a code block
    return typeof text === "string" ? JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "")) : null;
  } catch {
    return null;
  }
}

async function whisper(key: string, model: string, audio: Blob, fileName: string, options: Record<string, string | string[]>) {
  const form = new FormData();
  form.append("file", audio, fileName);
  form.append("model", model);
  form.append("language", "en");
  for (const [name, value] of Object.entries(options)) {
    for (const one of [value].flat()) form.append(name, one);
  }
  const res = await fetch(`${GROQ}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(26_000),
  });
  if (res.ok) return res.json();
  console.error("Whisper failed", model, res.status, await reason(res));
  throw Object.assign(new Error(String(res.status)), { status: res.status });
}

/**
 * Writes a recording down. `needed` must work, so it has a backup model.
 * `extra` is a second reading that may fail without losing the answer.
 */
export async function transcribe(
  audio: Blob,
  fileName: string,
  needed: Record<string, string | string[]>,
  extra: Record<string, string | string[]>
) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return NOT_SET_UP();
  const second = whisper(key, "whisper-large-v3", audio, fileName, extra).catch(() => null);
  let problem: Error & { status?: number };
  try {
    return { clean: await whisper(key, "whisper-large-v3", audio, fileName, needed), verbatim: await second };
  } catch (error) {
    problem = error as Error;
  }
  try {
    const clean = await whisper(key, "whisper-large-v3-turbo", audio, fileName, needed);
    alertOwner("whisper-backup", problem.message);
    return { clean, verbatim: await second };
  } catch (error) {
    alertOwner("whisper-down", `${problem.message}, ${(error as Error).message}`);
    return problem.status === 429 ? BUSY() : apiError("Your answer could not be written down. Try again.", 502);
  }
}
