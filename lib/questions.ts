import type { QuestionKind } from "./question-kind";

/**
 * Questions that fit every job, also for people who are still studying. No technical questions:
 * InterviewIQ trains how you answer, and an AI is not a safe judge of facts in every field.
 */
export const QUESTIONS: Record<Exclude<QuestionKind, "followup">, string[]> = {
  intro: ["Tell me about yourself.", "Walk me through your background."],
  story: [
    // Working with people
    "Tell me about a time you worked in a team.",
    "Tell me about a time you disagreed with a colleague or classmate.",
    "Describe a time you had to work with someone difficult.",
    "Tell me about a time you helped someone who was struggling.",
    "Tell me about a time you had to convince someone.",
    "Describe a time you dealt with an unhappy customer, colleague or classmate.",
    // Problems and pressure
    "Describe a challenge you faced and how you overcame it.",
    "Tell me about a time you worked under pressure.",
    "Tell me about a time you missed a deadline or almost did.",
    "Describe a time your plan had to change at the last minute.",
    "Tell me about a time you had to decide without all the information.",
    "Describe a time you had too much to do at once.",
    // Taking the lead
    "Describe a situation where you showed leadership.",
    "Tell me about a time you did more than you were asked to do.",
    "Tell me about a time you improved how something was done.",
    // Learning
    "Describe a time you failed and what you learned from it.",
    "Tell me about a mistake you made and how you fixed it.",
    "Tell me about a time you got hard feedback.",
    "Tell me about a time you had to learn something quickly.",
    "Tell me about a project you are proud of.",
  ],
  direct: [
    // You
    "What is your greatest strength?",
    "What is your greatest weakness?",
    "What motivates you in your work?",
    "How would a friend or colleague describe you?",
    "What kind of work gives you the most energy?",
    "What are you trying to get better at right now?",
    // This job
    "Why do you want to work here?",
    "Why should we hire you?",
    "Why are you looking for a new job?",
    "Where do you see yourself in 5 years?",
    "What would you do in your first month here?",
    "What kind of manager do you work best with?",
    // How you work
    "How do you prioritize tasks when you have multiple deadlines?",
    "How do you handle receiving critical feedback?",
    "How do you approach learning something new?",
    "What do you do when you do not agree with a decision?",
    "How do you stay calm when things go wrong?",
    "What would you do if you noticed a mistake after your work was sent?",
  ],
};

export const DEFAULT_QUESTIONS = Object.values(QUESTIONS).flat();

/** A question that was not asked yet. When all were asked, the round starts again. */
export function freshQuestion(pool: string[], asked: string[]): string {
  const left = pool.filter((q) => !asked.includes(q));
  const from = left.length ? left : pool.filter((q) => q !== asked.at(-1));
  return from[Math.floor(Math.random() * from.length)] ?? pool[0];
}
