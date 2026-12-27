import type { QuestionKind } from "./question-kind";

export interface TimedWord {
  word: string;
  start: number;
  end: number;
}

export type Mark = "filler" | "repeat";

export interface Token {
  text: string;
  mark?: Mark;
  /** Seconds of silence before this word, only when it is long enough to notice */
  pause?: number;
}

export interface SpeechReport {
  tokens: Token[];
  words: number;
  seconds: number;
  /** Words per minute, or null when the answer is too short to tell */
  pace: number | null;
  fillers: number;
  repeats: number;
  pauses: number;
  /** 0 to 100, or null when the answer is too short to judge */
  fluency: number | null;
}

/** Silence in the middle of a sentence that a listener notices */
export const PAUSE_IN_SENTENCE = 1;
/** Between sentences people breathe and think, so allow more */
export const PAUSE_BETWEEN_SENTENCES = 2.5;
const MIN_WORDS_TO_JUDGE = 20;
/** Below this there is no answer to mark. Whisper can also write "Thank you." for silence. */
export const minWords = (kind: QuestionKind) => (kind === "followup" ? 8 : 15);

export const countWords = (text: string) => text.split(/\s+/).filter((part) => plain(part)).length;

const SOUNDS = /^(u+h*m+|u+h+|e+r+m*|h+m+|m+h*m+)$/;
// Real words that are only fillers when they stand apart: "It was, like, hard"
const PHRASES = [["you", "know"], ["i", "mean"], ["kind", "of"], ["like"], ["basically"], ["actually"], ["literally"], ["right"]];
// Said twice on purpose, or correct English
const FINE_TWICE = new Set(["very", "really", "no", "yes", "had", "that", "so", "many", "much", "long"]);

export const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");
export const endsSentence = (s: string) => /[.!?…]["”']?$/.test(s);
const endsPart = (s: string) => /[,;:.!?…–—-]["”']?$/.test(s);

/** Whisper's timed words can come without punctuation, so take it from the full text. */
function withPunctuation(words: TimedWord[], text: string): TimedWord[] {
  const parts = text.split(/\s+/).filter((p) => plain(p));
  let from = 0;
  return words.map((w) => {
    const spoken = w.word.trim();
    for (let i = from; i < Math.min(from + 6, parts.length); i++) {
      if (plain(parts[i]) === plain(spoken)) {
        from = i + 1;
        return { ...w, word: parts[i] };
      }
    }
    return { ...w, word: spoken };
  });
}

function validWords(input: unknown): TimedWord[] {
  if (!Array.isArray(input)) return [];
  return input.filter(
    (w): w is TimedWord =>
      typeof w?.word === "string" && plain(w.word) !== "" && Number.isFinite(w.start) && Number.isFinite(w.end)
  );
}

/**
 * Marks fillers, repeated words and long pauses where they happened.
 * Returns null when the word-for-word reading is missing or cannot be trusted.
 */
export function analyseSpeech(rawWords: unknown, verbatim: string, clean: string): SpeechReport | null {
  const words = withPunctuation(validWords(rawWords), verbatim);
  if (words.length === 0) return null;

  // On unclear audio Whisper can invent text. Compare with the clean reading, without um and uh.
  const real = words.filter((w) => !SOUNDS.test(plain(w.word))).length;
  const expected = clean.split(/\s+/).filter((p) => plain(p)).length;
  if (real > expected * 1.6 + 5 || real < expected * 0.6 - 5) return null;

  const tokens: Token[] = words.map((w) => ({ text: w.word }));
  const gapBefore = (i: number) => (i > 0 && i < words.length ? words[i].start - words[i - 1].end : 0);

  // Pauses
  for (let i = 1; i < words.length; i++) {
    const limit = endsSentence(words[i - 1].word) ? PAUSE_BETWEEN_SENTENCES : PAUSE_IN_SENTENCE;
    if (gapBefore(i) >= limit) tokens[i].pause = Math.round(gapBefore(i) * 10) / 10;
  }

  // Fillers
  let fillers = 0;
  for (let i = 0; i < words.length; i++) {
    if (SOUNDS.test(plain(words[i].word))) {
      tokens[i].mark = "filler";
      fillers++;
      continue;
    }
    const phrase = PHRASES.find((p) => p.every((part, k) => i + k < words.length && plain(words[i + k].word) === part));
    if (!phrase) continue;
    const last = i + phrase.length - 1;
    const apartBefore = i > 0 && endsPart(words[i - 1].word) && !endsSentence(words[i - 1].word);
    const apartAfter = last < words.length - 1 && endsPart(words[last].word) && !endsSentence(words[last].word);
    if (apartBefore && apartAfter) {
      for (let k = i; k <= last; k++) tokens[k].mark = "filler";
      fillers++;
      i = last;
    }
  }

  // Repeats: "I I was", "in the in the", also with an "um" in between
  let repeats = 0;
  const spoken = words.map((_, i) => i).filter((i) => tokens[i].mark !== "filler");
  for (let s = 0; s < spoken.length; s++) {
    for (const size of [3, 2, 1]) {
      const first = spoken.slice(s, s + size);
      const second = spoken.slice(s + size, s + size * 2);
      if (second.length < size) continue;
      const same = first.every((w, k) => plain(words[w].word) === plain(words[second[k]].word));
      if (!same || first.some((w) => endsSentence(words[w].word))) continue;
      if (size === 1 && FINE_TWICE.has(plain(words[first[0]].word))) continue;
      // "sixty, sixty" style lists of digits are data, not a slip
      if (size === 1 && /^\p{N}+$/u.test(plain(words[first[0]].word))) continue;
      first.forEach((w) => { tokens[w].mark = "repeat"; });
      repeats++;
      s += size - 1;
      break;
    }
  }

  const pauses = tokens.filter((t) => t.pause).length;
  const count = words.length;
  const seconds = Math.max(0, words[count - 1].end - words[0].start);
  const judged = count >= MIN_WORDS_TO_JUDGE;
  const per100 = (n: number) => (n / count) * 100;

  return {
    tokens,
    words: count,
    seconds: Math.round(seconds),
    pace: judged && seconds >= 8 ? Math.round((count / seconds) * 60) : null,
    fillers,
    repeats,
    pauses,
    fluency: judged
      ? Math.max(0, Math.round(100 - 5 * per100(fillers) - 5 * per100(repeats) - 5 * per100(pauses)))
      : null,
  };
}
