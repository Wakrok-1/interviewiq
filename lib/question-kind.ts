export type PartKey =
  | "situation" | "task" | "action" | "result"
  | "point" | "reason" | "example"
  | "now" | "past" | "next"
  | "answer" | "detail";

export type QuestionKind = "story" | "direct" | "intro" | "followup";

interface Kind {
  name: string;
  /** Shown under the question, before you answer */
  help: string;
  /** What a full answer covers, with the meaning that the AI is given */
  parts: Partial<Record<PartKey, string>>;
}

export const KINDS: Record<QuestionKind, Kind> = {
  story: {
    name: "Story question",
    help: "Tell one story from your past: the situation, your task, what you did, and the result.",
    parts: {
      situation: "the background: where, when or what was going on",
      task: "the candidate's own responsibility or the problem they had to solve",
      action: "what the candidate personally did",
      result: "the outcome, the impact or a lesson learned",
    },
  },
  direct: {
    name: "Direct question",
    help: "Answer it in one sentence, give your reason, then a short example.",
    parts: {
      point: "a direct answer to the question",
      reason: "why the candidate says so",
      example: "something concrete from their own work, study or life that shows it",
    },
  },
  intro: {
    name: "Introduction",
    help: "Say what you do now, what you did before, and what you want next.",
    parts: {
      now: "who the candidate is or what they do now",
      past: "earlier work, study or achievements",
      next: "what they want next or why this job fits",
    },
  },
  followup: {
    name: "Follow-up",
    help: "Answer exactly what was asked, with one concrete detail such as a number, a name or a step.",
    parts: {
      answer: "a direct answer to what the follow-up asked",
      detail: "one concrete detail: a number, a name, a step or a reason",
    },
  },
};

const INTRO = /\babout yourself\b|\bintroduce yourself\b|\bwalk me through your (resume|résumé|cv|background)\b/i;
const STORY = [
  /\ba time\b/i,
  /\bhave you ever\b/i,
  /\b(how|when|what) did you\b/i,
  /\bthe last time you\b/i,
  /\bwhat (is|was) (the|your) (biggest|greatest|hardest|proudest|worst) (challenge|mistake|failure|achievement|accomplishment|project)\b/i,
  /\b(tell me about|describe|share|give me|give) (a|an|one|your (biggest|greatest|hardest|proudest)) (\w+ )?(situation|challenge|conflict|project|mistake|failure|problem|achievement|accomplishment|example|experience)\b/i,
];

/**
 * For the built-in questions and the ones people add: fixed rules, so the same question is always
 * marked in the same way. The full interview does not use this, because there we know the kind
 * before the AI writes the question.
 */
export function questionKind(question: string): QuestionKind {
  if (INTRO.test(question)) return "intro";
  return STORY.some((rule) => rule.test(question)) ? "story" : "direct";
}

export const isKind = (value: unknown): value is QuestionKind => typeof value === "string" && Object.hasOwn(KINDS, value);

export const partKeys = (kind: QuestionKind) => Object.keys(KINDS[kind].parts) as PartKey[];
