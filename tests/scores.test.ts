import { describe, expect, it } from "vitest";
import { BodyTally, eyeOpenness, headRegion, hintFor, looksAtCamera, median, readDistance, readPosture, readShoulders, type Point } from "@/lib/body";
import type { AIFeedback } from "@/lib/feedback";
import { questionKind, type PartKey } from "@/lib/question-kind";
import { DEFAULT_QUESTIONS, freshQuestion, QUESTIONS } from "@/lib/questions";
import { totalScore } from "@/lib/score";
import { marginRows, splitSentences } from "@/lib/sentences";
import { loudness, SPEECH_LEVEL } from "@/lib/sound";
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
  const story: AIFeedback = { kind: "story", relevanceScore: 80, grammarScore: 60, sentenceParts: [["situation"], ["task", "action"]], strengths: [], improvements: [] };
  it("adds up what is shown", () => expect(totalScore(story, 100)).toMatchObject({ overall: 78, held: false })); // 75*40% + 80*30% + 60*15% + 100*15%
  it("counts the parts that fit the question", () =>
    expect(totalScore({ ...story, kind: "direct", sentenceParts: [["point"], []] }, null).parts[0]).toMatchObject({ label: "Structure, 1 of 3 parts", score: 33 }));
  it("leaves fluency out when it was not measured", () => expect(totalScore(story, null).overall).toBe(74));
  it("does not let good grammar rescue an answer to another question", () => {
    expect(totalScore({ ...story, relevanceScore: 5, grammarScore: 90, sentenceParts: [[]] }, 100)).toMatchObject({ overall: 15, held: true });
    expect(totalScore({ ...story, relevanceScore: 0, grammarScore: 100 }, 100).overall).toBe(10);
  });
});

describe("kinds of questions", () => {
  it("sorts every built-in question into its own kind", () => {
    for (const [kind, list] of Object.entries(QUESTIONS)) for (const q of list) expect([q, questionKind(q)]).toEqual([q, kind]);
    expect(new Set(DEFAULT_QUESTIONS).size).toBe(DEFAULT_QUESTIONS.length);
  });
  it("asks every question once before one comes back", () => {
    const pool = ["a", "b", "c"];
    expect(freshQuestion(pool, ["a", "c"])).toBe("b");
    for (let i = 0; i < 20; i++) expect(freshQuestion(pool, ["a", "b", "c"])).not.toBe("c");
    expect(freshQuestion(["a"], ["a"])).toBe("a");
  });
  it.each([
    ["Give me an example of a hard decision", "story"], ["Have you ever missed a deadline?", "story"],
    ["What is your biggest achievement?", "story"], ["How did you handle a conflict?", "story"], ["Tell me about an experience that changed you", "story"], ["How do you handle conflict?", "direct"], ["What would you do if a deadline moved?", "direct"], ["Describe your ideal job", "direct"], ["Walk me through your CV", "intro"],
  ])("%s: %s", (q, kind) => expect(questionKind(q)).toBe(kind));
});

describe("labels in the margin", () => {
  const rows = (line: string, clean: string, parts: PartKey[][]) =>
    marginRows(say(line).tokens, clean, parts).map((r) => [r.labels.join(), r.tokens.map((t) => t.text).join(" ")]);
  it("splits sentences, but not numbers and names", () =>
    expect(splitSentences("We used Node.js 3.5 daily. It worked! Really")).toEqual(["We used Node.js 3.5 daily.", "It worked!", "Really"]));
  it("puts each part at its own sentence, with the um before it", () =>
    expect(rows("The the reports were late. Um, I I was asked to fix it. So I built a tool.",
      "The reports were late. I was asked to fix it. So I built a tool.", [["situation"], ["task"], ["action"]])).toEqual([
      ["situation", "The the reports were late."], ["task", "Um, I I was asked to fix it."], ["action", "So I built a tool."]]));
  it("joins neighbours with the same part and leaves unlabelled sentences where they are", () =>
    expect(rows("Hello there. We were late. Very late. I fixed it.", "Hello there. We were late. Very late. I fixed it.",
      [[], ["situation"], ["situation"], ["action", "result"]])).toEqual([
      ["", "Hello there."], ["situation", "We were late. Very late."], ["action,result", "I fixed it."]]));
  it("does not write a part again while it goes on", () =>
    expect(rows("I was asked, so I talked. Then I built it.", "I was asked, so I talked. Then I built it.", [["task", "action"], ["action"]])).toEqual([
      ["task,action", "I was asked, so I talked. Then I built it."]]));
  it("never loses a word when the two readings differ", () => {
    const line = "We let a team of 4. Then it broke and and we fixed it.";
    const r = marginRows(say(line).tokens, "We led a team of four. Then, it broke. We fixed it.", [["situation"], ["task"], ["action"]]);
    expect(r.flatMap((x) => x.tokens.map((t) => t.text)).join(" ")).toBe(line);
    expect(r.map((x) => x.labels.join())).toEqual(["situation", "task", "action"]);
  });
  it("keeps a label whose sentence cannot be found", () =>
    expect(rows("We were late.", "We were late. Bananas everywhere.", [["situation"], ["result"]])).toEqual([["situation,result", "We were late."]]));
});

describe("body language", () => {
  function face({ nose = 0.5, iris = 0.5, open = 0.03, drop = 0.53 } = {}): Point[] {
    const f: Point[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    f[234] = { x: 0.3, y: 0.5 }; f[454] = { x: 0.7, y: 0.5 }; f[1] = { x: 0.3 + 0.4 * nose, y: drop }; f[152] = { x: 0.5, y: 0.75 };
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
    expect(looks(face({ drop: 0.65 }))).toBe(false);
    expect(looks(face({ open: 0.01 }))).toBe(false);
  });
  it("compares narrow eyes with their own normal", () => {
    const narrow = face({ open: 0.012 });
    expect(looks(narrow, eyeOpenness(narrow, 4 / 3))).toBe(true);
    expect(median([3, 1, 2])).toBe(2);
  });
  it("knows when you sit too far or too close", () => {
    const f = face(); // 40% of the picture
    expect(readDistance(f, 1280, 1280, true)).toBe("fine");
    expect(readDistance(f, 100, 1280, true)).toBe("far");
    const near = f.map((p) => ({ x: 0.5 + (p.x - 0.5) * 1.5, y: p.y }));
    expect(readDistance(near, 1280, 1280, false)).toBe("close");
    expect(readDistance(near, 1280, 1280, true)).toBe("fine");
  });
  it("zooms in on the head and stays inside the picture", () => {
    const at = (x: number, y: number, size: number) => {
      const p: Point[] = Array.from({ length: 33 }, () => ({ x, y, visibility: 1 }));
      p[11] = { x: x + size / 2, y: y + 0.2, visibility: 1 }; p[12] = { x: x - size / 2, y: y + 0.2, visibility: 1 };
      return p;
    };
    const small = headRegion(at(0.5, 0.5, 0.15), 1280, 720, null)!;
    expect(small.side).toBeCloseTo(0.15 * 1280 * 1.3);
    expect(small.x + small.side / 2).toBeCloseTo(640);
    expect(headRegion(at(0.51, 0.5, 0.15), 1280, 720, small)).toBe(small);
    expect(headRegion(at(0.7, 0.5, 0.15), 1280, 720, small)).not.toBe(small);
    expect(headRegion(at(0.02, 0.05, 0.9), 1280, 720, null)).toEqual({ x: 0, y: 0, side: 720 });
    expect(headRegion(undefined, 1280, 720, small)).toBeNull();
  });
  // The same person, measured with the real model in a phone, a close phone and a laptop picture
  const person = (leftY: number, rightY: number, width: number, ears: number): Point[] => {
    const p: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: ears }));
    p[11] = { x: 0.5 + width / 2, y: leftY, visibility: 1 }; p[12] = { x: 0.5 - width / 2, y: rightY, visibility: 1 };
    return p;
  };
  it("gives the same posture for the same person on a phone and a laptop", () => {
    const phone = readShoulders(person(0.56, 0.45, 0.49, 0.275), 3 / 4)!;
    const laptop = readShoulders(person(0.64, 0.56, 0.35, 0.31), 4 / 3)!;
    expect(Math.abs(phone.neck - laptop.neck)).toBeLessThan(0.05);
    expect([phone, laptop].map((s) => readPosture(s, s.neck))).toEqual(["good", "good"]);
  });
  it("notices sinking down and one low shoulder", () => {
    expect(readPosture({ slope: 0.1, neck: 0.45 }, 0.6)).toBe("poor");
    expect(readPosture({ slope: 0.45, neck: 0.6 }, 0.6)).toBe("poor");
    expect(readPosture({ slope: 0.1, neck: 0.4 }, 0.4)).toBe("good");
  });
  it("does not guess when the shoulders are out of the picture", () => {
    expect(readShoulders(undefined, 1)).toBeNull();
    expect(readShoulders(person(1.1, 0.9, 0.9, 0.5), 1)).toBeNull();
    expect(readPosture(null, 0.6)).toBeNull();
  });
  it("gives one calm piece of advice", () => {
    const many = (m: object) => Array(15).fill({ eyeContact: true, posture: "good", distance: "fine", ...m });
    expect(hintFor(many({}))).toMatch("Good");
    expect(hintFor([...many({}).slice(3), ...many({ eyeContact: false }).slice(12)])).toMatch("Good");
    expect(hintFor(many({ eyeContact: false }))).toBe("Look at the camera");
    expect(hintFor(many({ eyeContact: null }))).toBe("Move your face into the picture");
    expect(hintFor(many({ posture: "poor" }))).toBe("Sit up straight");
    expect(hintFor(many({ distance: "far", eyeContact: null }))).toBe("Come a little closer");
    expect(hintFor(many({ distance: "close", posture: null }))).toMatch("Move back");
  });
  const during = (checks: { every: number; count: number }, at: (i: number) => { eyeContact: boolean | null; posture: "good" | "poor" | null }) => {
    const t = new BodyTally();
    for (let i = 0; i <= checks.count; i++) t.add({ distance: "fine", ...at(i) }, i * checks.every);
    return t.report();
  };
  it("reports the whole answer, also on a slow phone", () => {
    const at = (n: number) => (i: number) => ({ eyeContact: i <= n * 0.8, posture: "good" as const });
    expect(during({ every: 100, count: 100 }, at(100))).toEqual({ eyeContact: 80, posture: 100 });
    expect(during({ every: 700, count: 10 }, at(10))).toEqual({ eyeContact: 80, posture: 100 });
  });
  it("says why there is no number", () => {
    expect(new BodyTally().report().eyeContact).toBe("not ready");
    expect(during({ every: 100, count: 10 }, () => ({ eyeContact: true, posture: "good" })).eyeContact).toBe("too short");
    expect(during({ every: 100, count: 50 }, () => ({ eyeContact: true, posture: null }))).toEqual({ eyeContact: 100, posture: "not in view" });
  });
});

describe("hearing the microphone", () => {
  it("tells speech from a quiet room", () => {
    const wave = (size: number) => Array.from({ length: 200 }, (_, i) => Math.sin(i / 5) * size);
    expect(loudness([])).toBe(0);
    expect(loudness(wave(0.1))).toBeGreaterThan(SPEECH_LEVEL);
    expect(loudness(wave(0.003))).toBeLessThan(SPEECH_LEVEL);
  });
});
