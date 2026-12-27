import { describe, expect, it } from "vitest";
import { BodyTally, eyeOpenness, looksAtCamera, median, readPosture, type Point } from "@/lib/body";
import type { AIFeedback } from "@/lib/feedback";
import { totalScore } from "@/lib/score";
import { analyseSpeech } from "@/lib/speech";

/** Each word takes 0.3 s with 0.1 s between. "[2]" adds 2 seconds of silence. */
function say(line: string, punctuationInWords = false) {
  let time = 0;
  const words: { word: string; start: number; end: number }[] = [];
  for (const part of line.split(" ")) {
    const silence = part.match(/^\[(.+)\]$/);
    if (silence) { time += Number(silence[1]); continue; }
    words.push({ word: punctuationInWords ? part : part.replace(/[^\w']/g, ""), start: time, end: time + 0.3 });
    time += 0.4;
  }
  const text = line.replace(/\[.+?\] /g, "");
  return analyseSpeech(words, text, text)!;
}
const marked = (r: ReturnType<typeof say>, mark: string) => r.tokens.filter((t) => t.mark === mark).map((t) => t.text);

describe("fillers", () => {
  it("leaves real words alone", () => {
    const r = say("I like working in a team, so I actually took the right approach. You know the result. Basically, it worked.");
    expect(r.fillers).toBe(0);
    expect(r.fluency).toBe(100);
  });
  it("finds sounds, and words that stand apart", () => {
    const r = say("Um, I was, uh, the lead and it was, like, hard and, you know, long. Hmm.");
    expect(marked(r, "filler")).toEqual(["Um,", "uh,", "like,", "you", "know,", "Hmm."]);
    expect(r.fillers).toBe(5);
  });
  it("does not take her, hum or erase for a sound", () => expect(say("I told her the hum would erase human error").fillers).toBe(0));
});

describe("repeats", () => {
  it("marks the extra words and keeps the last one", () => {
    const r = say("I I I led the um the team in the in the office.");
    expect(marked(r, "repeat")).toEqual(["I", "I", "the", "in", "the"]);
    expect(r.repeats).toBe(4);
  });
  it("accepts normal English and a new sentence", () =>
    expect(say("It was very very hard. I had had enough. I left the team. Team work matters, 20 20 vision.").repeats).toBe(0));
});

describe("pauses", () => {
  it("counts long silence, more patiently between sentences", () => {
    const r = say("We [0.6] had [1.5] a plan. [1.5] It worked. [3] Then we left.");
    expect(r.tokens.filter((t) => t.pause).map((t) => [t.text, t.pause])).toEqual([["a", 1.6], ["Then", 3.1]]);
    expect(r.pauses).toBe(2);
  });
  it("works whether or not the timed words carry punctuation", () =>
    expect(say("We had a plan. [1.5] It worked.", true).pauses).toBe(say("We had a plan. [1.5] It worked.").pauses));
});

describe("fluency", () => {
  it("does not judge a very short answer", () => expect(say("I like it.")).toMatchObject({ fluency: null, pace: null }));
  it("measures pace", () => expect(say(Array(40).fill("w").map((w, i) => w + i).join(" ")).pace).toBe(151));
  it("depends on how often, not on how long the answer is", () => {
    const words = (n: number, from: number) => Array.from({ length: n }, (_, i) => `w${from + i}`).join(" ");
    const once = say(`um ${words(49, 0)}`);
    const twice = say(`um ${words(49, 0)} um ${words(49, 100)}`);
    expect(once.fluency).toBe(90);
    expect(twice.fluency).toBe(90);
  });
  it("says nothing when the reading is missing or invented", () => {
    expect(analyseSpeech([], "", "Hello.")).toBeNull();
    expect(analyseSpeech(null, "", "Hello.")).toBeNull();
    expect(analyseSpeech([{ word: 3 }], "", "Hello.")).toBeNull();
    const invented = "I was going to the store to buy the things that we needed".split(" ").map((word, i) => ({ word, start: i, end: i + 0.5 }));
    expect(analyseSpeech(invented, "", "Yes.")).toBeNull();
  });
});

describe("overall score", () => {
  const base: AIFeedback = { isBehavioral: false, relevanceScore: 80, grammarScore: 60, starComponents: null, strengths: [], improvements: [], tip: "" };
  const star = { ...base, isBehavioral: true, starComponents: { situation: true, task: true, action: true, result: false } };
  it("adds up what is shown", () => {
    expect(totalScore(base, 100).overall).toBe(80); // 80*50% + 60*25% + 100*25%
    expect(totalScore(star, 100).overall).toBe(78); // 75*40% + 80*30% + 60*15% + 100*15%
  });
  it("leaves fluency out when it was not measured", () => {
    const r = totalScore(base, null);
    expect(r.overall).toBe(73);
    expect(r.parts.map((p) => p.weight)).toEqual([67, 33]);
  });
});

describe("body language", () => {
  function face({ nose = 0.5, iris = 0.5, open = 0.03 } = {}): Point[] {
    const f: Point[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    f[234] = { x: 0.3, y: 0.5 }; f[454] = { x: 0.7, y: 0.5 }; f[1] = { x: 0.3 + 0.4 * nose, y: 0.55 };
    f[33] = { x: 0.36, y: 0.4 }; f[133] = { x: 0.46, y: 0.4 }; f[362] = { x: 0.54, y: 0.4 }; f[263] = { x: 0.64, y: 0.4 };
    f[468] = { x: 0.36 + 0.1 * iris, y: 0.4 }; f[473] = { x: 0.54 + 0.1 * iris, y: 0.4 };
    for (const [up, low] of [[159, 145], [386, 374]]) { f[up] = { x: 0.5, y: 0.4 - open / 2 }; f[low] = { x: 0.5, y: 0.4 + open / 2 }; }
    return f;
  }
  const looks = (f: Point[], usual = 0.225) => looksAtCamera(f, eyeOpenness(f, 4 / 3), usual);
  it("needs the head, the irises and the eyelids", () => {
    expect(looks(face())).toBe(true);
    expect(looks(face({ nose: 0.85 }))).toBe(false);
    expect(looks(face({ iris: 0.9 }))).toBe(false);
    expect(looks(face({ open: 0.01 }))).toBe(false);
  });
  it("compares narrow eyes with their own normal", () => {
    const narrow = face({ open: 0.012 });
    expect(looks(narrow, eyeOpenness(narrow, 4 / 3))).toBe(true);
    expect(median([3, 1, 2])).toBe(2);
  });
  it("knows when it sees nothing", () => expect(readPosture(undefined, undefined)).toBeNull());
  it("reports the whole answer, not the last moment", () => {
    const t = new BodyTally();
    for (let i = 0; i < 100; i++) t.add({ eyeContact: i < 80, posture: i % 2 ? "good" : "poor" });
    expect(t.report()).toEqual({ eyeContact: 80, posture: 50 });
  });
  it("says nothing when it saw too little", () => {
    const t = new BodyTally();
    expect(t.report()).toEqual({ eyeContact: null, posture: null });
    for (let i = 0; i < 100; i++) t.add({ eyeContact: i < 40 ? true : null, posture: "good" });
    expect(t.report()).toEqual({ eyeContact: null, posture: 100 });
  });
});
