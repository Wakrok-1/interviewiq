import { isFeedback, type AIFeedback } from "./feedback";
import type { QuestionKind } from "./question-kind";

export type Marked = { feedback: AIFeedback } | { error: string };

/** Sends one answer to be marked, by the rules of its kind of question. `before` is the turn that a follow-up question is about. */
export async function markAnswer(
  question: string,
  transcript: string,
  kind: QuestionKind,
  before?: { question: string; transcript: string }
): Promise<Marked> {
  return post("/api/analyze", { question, transcript, kind, before: before && { question: before.question, transcript: before.transcript } }).then(
    (r) => ("error" in r ? r : isFeedback(r.data) ? { feedback: r.data } : { error: "The feedback did not load. Try again." })
  );
}

export async function post(url: string, body: unknown): Promise<{ data: unknown } | { error: string }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data) return { data };
    return { error: typeof data?.error === "string" ? data.error : "That did not work. Try again." };
  } catch {
    return { error: "No connection. Check your internet and try again." };
  }
}
