import { missingParts, type AIFeedback } from "./feedback";
import { partKeys } from "./question-kind";

export interface ScorePart {
  label: string;
  score: number;
  /** Share of the overall score, in percent */
  weight: number;
}

export interface Score {
  overall: number;
  parts: ScorePart[];
  /** True when the answer missed the question, so the total was held down */
  held: boolean;
}

/** Good grammar cannot rescue an answer to another question */
export const MAX_ABOVE_RELEVANCE = 10;

/**
 * The AI judges the content, this adds it up. Fluency is measured from the
 * recording. When it is missing, the other parts share its weight.
 */
export function totalScore(feedback: AIFeedback, fluency: number | null): Score {
  const wanted = partKeys(feedback.kind).length;
  const found = wanted - missingParts(feedback).length;
  const parts: ScorePart[] = [
    { label: `Structure, ${found} of ${wanted} parts`, score: Math.round((found / wanted) * 100), weight: 40 },
    { label: "Answers the question", score: feedback.relevanceScore, weight: 30 },
    { label: "Grammar and clarity", score: feedback.grammarScore, weight: 15 },
  ];
  if (fluency !== null) parts.push({ label: "Fluency", score: fluency, weight: 15 });

  const total = parts.reduce((sum, p) => sum + p.weight, 0);
  const sum = Math.round(parts.reduce((all, p) => all + p.score * p.weight, 0) / total);
  const limit = feedback.relevanceScore + MAX_ABOVE_RELEVANCE;
  return { overall: Math.min(sum, limit), parts, held: sum > limit };
}
