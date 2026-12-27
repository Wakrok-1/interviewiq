export const STAR_KEYS = ["situation", "task", "action", "result"] as const;
export type StarKey = (typeof STAR_KEYS)[number];

export interface AIFeedback {
  isBehavioral: boolean;
  relevanceScore: number;
  grammarScore: number;
  /** For every sentence, the STAR parts it covers. null when STAR does not fit the question. */
  sentenceParts: StarKey[][] | null;
  strengths: string[];
  improvements: string[];
  tip: string;
}

function score(value: unknown): number | null {
  if (value === null || value === "" || typeof value === "boolean") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : null;
}

function lines(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string" && v.trim() !== "")
    .slice(0, 2)
    .map((v) => v.trim().slice(0, 400));
}

/**
 * Checks what the AI sent back. Returns null when a needed score is missing,
 * so the page never shows half a result.
 */
export function parseFeedback(raw: unknown, sentenceCount: number): AIFeedback | null {
  let data = raw;
  if (typeof raw === "string") {
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;

  const relevanceScore = score(d.relevanceScore);
  const grammarScore = score(d.grammarScore);
  if (relevanceScore === null || grammarScore === null) return null;

  const isBehavioral = d.isBehavioral === true;
  let sentenceParts: StarKey[][] | null = null;
  if (isBehavioral) {
    if (!d.sentenceParts || typeof d.sentenceParts !== "object") return null;
    const labels = d.sentenceParts as Record<string, unknown>; // {"1": ["situation"], "2": []}
    sentenceParts = Array.from({ length: sentenceCount }, (_, i) => {
      const found = labels[String(i + 1)];
      return STAR_KEYS.filter((key) => Array.isArray(found) && found.includes(key));
    });
  }

  return {
    isBehavioral,
    relevanceScore,
    grammarScore,
    sentenceParts,
    strengths: lines(d.strengths),
    improvements: lines(d.improvements),
    tip: typeof d.tip === "string" ? d.tip.trim().slice(0, 600) : "",
  };
}

/** The STAR parts that no sentence covers */
export function missingParts(sentenceParts: StarKey[][] | null): StarKey[] {
  return sentenceParts ? STAR_KEYS.filter((key) => !sentenceParts.some((s) => s.includes(key))) : [];
}

/** Our own server already checked the content. This only tells a result from something else. */
export function isFeedback(data: unknown): data is AIFeedback {
  const d = data as AIFeedback | null;
  return typeof d?.relevanceScore === "number" && Array.isArray(d.improvements) && d.sentenceParts !== undefined;
}
