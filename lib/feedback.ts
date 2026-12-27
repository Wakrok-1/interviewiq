export const STAR_KEYS = ["situation", "task", "action", "result"] as const;
export type StarKey = (typeof STAR_KEYS)[number];

export interface AIFeedback {
  isBehavioral: boolean;
  relevanceScore: number;
  grammarScore: number;
  fluencyScore: number;
  starScore: number | null;
  starComponents: Record<StarKey, boolean> | null;
  overallScore: number;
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
export function parseFeedback(raw: unknown): AIFeedback | null {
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
  const fluencyScore = score(d.fluencyScore);
  const overallScore = score(d.overallScore);
  if (relevanceScore === null || grammarScore === null || fluencyScore === null || overallScore === null) {
    return null;
  }

  const isBehavioral = d.isBehavioral === true;
  const parts = d.starComponents as Record<string, unknown> | null | undefined;
  const hasStar = isBehavioral && !!parts && typeof parts === "object";

  return {
    isBehavioral,
    relevanceScore,
    grammarScore,
    fluencyScore,
    overallScore,
    starScore: hasStar ? score(d.starScore) : null,
    starComponents: hasStar
      ? {
          situation: parts.situation === true,
          task: parts.task === true,
          action: parts.action === true,
          result: parts.result === true,
        }
      : null,
    strengths: lines(d.strengths),
    improvements: lines(d.improvements),
    tip: typeof d.tip === "string" ? d.tip.trim().slice(0, 600) : "",
  };
}
