import type { BodyReport } from "./body";
import type { AIFeedback } from "./feedback";
import type { QuestionKind } from "./question-kind";
import { totalScore } from "./score";
import { plain, type SpeechReport } from "./speech";

/** What each turn of the interview is for. Fixed here, so the AI only writes the words. */
export type Step = "opening" | "story" | "gap" | "followup";

/** How the answer to each step is marked. Decided here, never guessed from the words of the AI. */
export const STEP_KIND: Record<Step, QuestionKind> = {
  opening: "intro",
  story: "story",
  gap: "direct",
  followup: "followup",
};

export const PLANS = {
  short: ["opening", "followup", "story", "followup"],
  full: ["opening", "followup", "story", "followup", "gap", "followup"],
} satisfies Record<string, Step[]>;
export type Length = keyof typeof PLANS;

export interface Setup {
  job: string;
  ad: string;
  resume: string;
  length: Length;
  /** The main weak point of the last interview, so it comes back */
  focus: string;
}

export interface Turn {
  question: string;
  step: Step;
  transcript: string;
  speech: SpeechReport | null;
  body: BodyReport | null;
  feedback: AIFeedback | null;
}

export const MAX_JOB = 120;
export const MAX_TEXT = 6000;

/** The interviewer does not need to know how to reach you. */
export function withoutContacts(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/(?<![\w/.-])\+?\(?\d[\d\s().-]{7,}\d(?![\w/])/g, (found) =>
      // Keeps years such as "2023 - 2026"
      found.replace(/\D/g, "").length >= 9 ? "[phone]" : found
    );
}

export const clean = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export function readQuestion(raw: unknown): { question: string } | null {
  const question = clean((raw as { question?: unknown } | null)?.question, 400).replace(/\s+/g, " ");
  return question.length >= 10 ? { question } : null;
}

export interface Point {
  text: string;
  /** Your own words, checked against the transcript. Empty when it is about something missing. */
  quote: string;
  /** Number of the answer, from 1 */
  answer: number | null;
  fix?: string;
}

export interface Requirement {
  need: string;
  shown: "yes" | "partly" | "no";
}

export interface Summary {
  summary: string;
  strengths: Point[];
  weaknesses: Point[];
  requirements: Requirement[];
}

const words = (text: string) => ` ${text.split(/\s+/).map(plain).filter(Boolean).join(" ")} `;

/**
 * Checks the report. A quote that the person never said is removed, and a strength without
 * a real quote is dropped, because praise without proof is what makes feedback feel generic.
 */
export function readSummary(raw: unknown, answers: string[], hasAd: boolean): Summary | null {
  const d = raw as Record<string, unknown> | null;
  const summary = clean(d?.summary, 500);
  if (!d || !summary || !Array.isArray(d.weaknesses)) return null;
  const said = answers.map(words);

  const points = (list: unknown): Point[] =>
    (Array.isArray(list) ? list : []).flatMap((item: Record<string, unknown> | null) => {
      const text = clean(item?.point, 300);
      if (!text) return [];
      const wanted = clean(item?.quote, 300);
      const number = Number(item?.answer);
      const named = Number.isInteger(number) && number >= 1 && number <= answers.length ? number : null;
      const needle = words(wanted);
      // The AI sometimes gives the right quote with the wrong number
      const found = needle.trim() ? said.findIndex((s) => s.includes(needle)) + 1 : 0;
      const here = named && needle.trim() && said[named - 1].includes(needle) ? named : found || null;
      return [{ text, quote: here ? wanted : "", answer: here ?? named, fix: clean(item?.fix, 300) || undefined }];
    });

  const requirements = (hasAd && Array.isArray(d.requirements) ? d.requirements : [])
    .map((r: Record<string, unknown> | null) => ({ need: clean(r?.need, 160), shown: r?.shown }))
    .filter((r): r is Requirement => !!r.need && ["yes", "partly", "no"].includes(r.shown as string))
    .slice(0, 6);

  return {
    summary,
    strengths: points(d.strengths).filter((p) => p.quote).slice(0, 2),
    weaknesses: points(d.weaknesses).slice(0, 2),
    requirements,
  };
}

/** The score of one answer. Too short or empty is 0, as it would be in a real interview. */
export const turnScore = (turn: Turn) =>
  turn.feedback ? totalScore(turn.feedback, turn.speech?.fluency ?? null).overall : 0;

export const interviewScore = (turns: Turn[]) =>
  turns.length ? Math.round(turns.reduce((sum, t) => sum + turnScore(t), 0) / turns.length) : 0;

/** Average of the answers where it was measured */
export function averageShare(turns: Turn[], key: keyof BodyReport): number | null {
  const shares = turns.map((t) => t.body?.[key]).filter((s) => typeof s === "number");
  return shares.length ? Math.round(shares.reduce((a, b) => a + b, 0) / shares.length) : null;
}
