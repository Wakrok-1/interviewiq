import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as nextQuestion } from "@/app/api/next-question/route";
import { POST as report } from "@/app/api/report/route";
import { averageShare, interviewScore, PLANS, readSummary, withoutContacts, type Turn } from "@/lib/interview";

const groq = vi.fn();
let visitor = 0;
const send = (path: string, body: unknown) =>
  new NextRequest(`https://iq.test/api/${path}`, {
    method: "POST", body: JSON.stringify(body),
    headers: { host: "iq.test", origin: "https://iq.test", "x-forwarded-for": `10.1.0.${++visitor}` },
  });
const reply = (value: unknown) => Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });
const asked = () => {
  const [system, user] = JSON.parse(groq.mock.calls.at(-1)![1].body).messages;
  return { system: system.content as string, input: JSON.parse(user.content) };
};

beforeEach(() => {
  process.env.GROQ_API_KEY = "test-key";
  groq.mockReset();
  vi.stubGlobal("fetch", groq);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

const A1 = "I am a junior developer and I built a small tool that checks reports every night for my team.";
const A2 = "We used Python because it was fast to write, and I tested it with old reports first.";

describe("contacts in a resume", () => {
  it("removes email and phone, keeps years, grades and links", () => {
    expect(withoutContacts("a.b@mail.com, +60 12-345 6789, 012-3456789")).toBe("[email], [phone], [phone]");
    const keep = "2023 - 2026, CGPA 3.53, March 2026 to September 2026, github.com/me/2024-10-12-log, 1,200 users";
    expect(withoutContacts(keep)).toBe(keep);
  });
});

describe("POST /api/next-question", () => {
  const base = { job: "Junior developer", length: "short", ad: "Python", resume: "Me, me@mail.com", focus: "Give results", turns: [] as object[] };
  it("follows the fixed order and hides contacts", async () => {
    groq.mockImplementation(async () => reply({ question: "Tell me about yourself and why this job fits." }));
    const res = await nextQuestion(send("next-question", base));
    expect(await res.json()).toEqual({ question: "Tell me about yourself and why this job fits.", step: "opening" });
    expect(asked().input.resume).toBe("Me, [email]");
    const second = await nextQuestion(send("next-question", { ...base, turns: [{ question: "Q1", transcript: A1 }] }));
    expect((await second.json()).step).toBe("followup");
    expect(asked().input.conversation).toEqual([{ question: "Q1", answer: A1 }]);
    expect(asked().system).toContain("in their own words");
    expect(asked().system).not.toContain(A1);
  });
  it("refuses a missing job, a wrong length and a finished interview", async () => {
    for (const bad of [{ ...base, job: " " }, { ...base, length: "toString" }, { ...base, turns: "x" }, { ...base, turns: PLANS.short.map(() => ({})) }, null]) {
      expect((await nextQuestion(send("next-question", bad))).status).toBe(400);
    }
    expect(groq).not.toHaveBeenCalled();
  });
  it("tries again when the question is empty", async () => {
    groq.mockResolvedValueOnce(reply({ question: "" })).mockResolvedValueOnce(reply({ question: "What did your tool change for the team?" }));
    expect((await nextQuestion(send("next-question", base))).status).toBe(200);
  });
});

describe("the report", () => {
  const raw = {
    summary: "Clear start. Say what changed.",
    strengths: [
      { point: "You named a real tool.", quote: "built a small tool, that checks reports", answer: 2 },
      { point: "Great leader.", quote: "I led forty people", answer: 1 },
    ],
    weaknesses: [{ point: "You never gave a result.", quote: "", answer: 1, fix: "Add one number." }, { point: "" }, null],
    requirements: [{ need: "Python", shown: "yes" }, { need: "SQL", shown: "maybe" }],
  };
  it("keeps only what was really said, with the right answer number", () => {
    const r = readSummary(raw, [A1, A2], true)!;
    expect(r.strengths).toEqual([{ text: "You named a real tool.", quote: "built a small tool, that checks reports", answer: 1, fix: undefined }]);
    expect(r.weaknesses).toEqual([{ text: "You never gave a result.", quote: "", answer: 1, fix: "Add one number." }]);
    expect(r.requirements).toEqual([{ need: "Python", shown: "yes" }]);
  });
  it("has no requirements without a job ad, and refuses half a report", () => {
    expect(readSummary(raw, [A1], false)!.requirements).toEqual([]);
    for (const bad of [null, {}, { summary: "x" }, "text"]) expect(readSummary(bad, [A1], true)).toBeNull();
  });
  it("needs something to report on", async () => {
    groq.mockImplementation(async () => reply(raw));
    const turns = [{ question: "Q1", transcript: A1 }, { question: "Q2", transcript: A2 }];
    expect((await report(send("report", { job: "Dev", ad: "", turns }))).status).toBe(200);
    expect(asked().system).not.toContain("requirements");
    expect((await report(send("report", { job: "Dev", turns: [{ question: "Q", transcript: "Thank you." }] }))).status).toBe(422);
    expect((await report(send("report", { job: "Dev", turns: [] }))).status).toBe(400);
  });
  it("counts an unanswered question as 0 and averages only what was measured", () => {
    const turn = (score: number | null, eyes: number | null): Turn => ({
      question: "Q", step: "followup", transcript: "", speech: null,
      body: { eyeContact: eyes ?? "too short", posture: "not in view" },
      feedback: score === null ? null : { kind: "followup", relevanceScore: score, grammarScore: score, sentenceParts: [["answer", "detail"]], strengths: [], improvements: [], tip: "" },
    });
    const turns = [turn(100, 80), turn(null, null)];
    expect(interviewScore(turns)).toBe(50);
    expect(averageShare(turns, "eyeContact")).toBe(80);
    expect(averageShare(turns, "posture")).toBeNull();
  });
});
