import { missingParts, STAR_KEYS, type AIFeedback } from "./feedback";

export interface ScorePart {
  label: string;
  score: number;
  /** Share of the overall score, in percent */
  weight: number;
}

export interface Score {
  overall: number;
  parts: ScorePart[];
}

/**
 * The AI judges the content, this adds it up. Fluency is measured from the
 * recording. When it is missing, the other parts share its weight.
 */
export function totalScore(feedback: AIFeedback, fluency: number | null): Score {
  const star = feedback.sentenceParts !== null;
  const found = STAR_KEYS.length - missingParts(feedback.sentenceParts).length;
  const parts: ScorePart[] = star
    ? [
        { label: `Structure, ${found} of 4 parts`, score: found * 25, weight: 40 },
        { label: "Answers the question", score: feedback.relevanceScore, weight: 30 },
        { label: "Grammar and clarity", score: feedback.grammarScore, weight: 15 },
      ]
    : [
        { label: "Answers the question", score: feedback.relevanceScore, weight: 50 },
        { label: "Grammar and clarity", score: feedback.grammarScore, weight: 25 },
      ];
  if (fluency !== null) parts.push({ label: "Fluency", score: fluency, weight: star ? 15 : 25 });

  const total = parts.reduce((sum, p) => sum + p.weight, 0);
  return {
    overall: Math.round(parts.reduce((sum, p) => sum + p.score * p.weight, 0) / total),
    parts: parts.map((p) => ({ ...p, weight: Math.round((p.weight / total) * 100) })),
  };
}
