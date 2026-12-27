import type { PartKey } from "./question-kind";
import { endsSentence, plain, type Token } from "./speech";

export function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  let current: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    current.push(word);
    if (endsSentence(word)) {
      sentences.push(current.join(" "));
      current = [];
    }
  }
  if (current.length) sentences.push(current.join(" "));
  return sentences;
}

export interface Row {
  labels: PartKey[];
  tokens: Token[];
}

/**
 * For every word in `from`, the place of the same word in `to`, or -1.
 * Finds the longest run of words that both have in the same order.
 */
function align(from: string[], to: string[]): number[] {
  const width = to.length + 1;
  const best = new Uint16Array((from.length + 1) * width);
  for (let i = from.length - 1; i >= 0; i--) {
    for (let j = to.length - 1; j >= 0; j--) {
      best[i * width + j] =
        from[i] === to[j]
          ? best[(i + 1) * width + j + 1] + 1
          : Math.max(best[(i + 1) * width + j], best[i * width + j + 1]);
    }
  }
  const places = new Array<number>(from.length).fill(-1);
  for (let i = 0, j = 0; i < from.length && j < to.length; ) {
    if (from[i] === to[j]) places[i++] = j++;
    else if (best[(i + 1) * width + j] >= best[i * width + j + 1]) i++;
    else j++;
  }
  return places;
}

/**
 * Splits the answer into rows, one for each part of a full answer, so the part can be written in the
 * margin. The AI read the clean transcript and the page shows the word-for-word one, so
 * the start of each sentence is looked up by matching the words of both.
 */
export function marginRows(tokens: Token[], transcript: string, parts: PartKey[][]): Row[] {
  const sentences = splitSentences(transcript).map((s) => s.split(" ").map(plain));
  const places = align(sentences.flat(), tokens.map((t) => plain(t.text)));

  const rows: Row[] = [];
  let from = 0;
  let word = 0;
  let labels: PartKey[] = [];
  sentences.forEach((sentence, i) => {
    const next = parts[i] ?? [];
    const first = places.slice(word, word + sentence.length).findIndex((p) => p >= 0);
    const place = first < 0 ? -1 : places[word + first] - first;
    word += sentence.length;
    if (next.every((key) => labels.includes(key))) return; // already written in the margin

    // An "um" or a repeated word right before a sentence belongs to it
    let start = Math.max(place, from);
    while (start > from && tokens[start - 1].mark && !endsSentence(tokens[start - 1].text)) start--;
    if (place < 0) {
      labels = [...labels, ...next.filter((key) => !labels.includes(key))];
      return;
    }
    if (start > from) {
      rows.push({ labels, tokens: tokens.slice(from, start) });
      from = start;
    }
    labels = next;
  });
  rows.push({ labels, tokens: tokens.slice(from) });
  return rows.filter((row) => row.tokens.length > 0);
}
