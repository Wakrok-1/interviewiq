import { Fragment, type CSSProperties } from "react";
import { missingParts, type AIFeedback } from "@/lib/feedback";
import { marginRows, type Row } from "@/lib/sentences";
import type { SpeechReport, Token } from "@/lib/speech";

interface Props {
  transcript: string;
  speech: SpeechReport | null;
  /** null while the answer is still being read */
  structure: Pick<AIFeedback, "kind" | "sentenceParts"> | null;
  /** The one place, besides the score, where the pen writes */
  notes: string[];
  /** Draw the marks one by one */
  animate?: boolean;
}

/** Words that carry the same mark next to each other are one mark, as in "you know". */
function groups(tokens: Token[]) {
  const out: { mark?: Token["mark"]; pause?: number; text: string }[] = [];
  for (const token of tokens) {
    const last = out.at(-1);
    if (last && last.mark === token.mark && !token.pause) last.text += ` ${token.text}`;
    else out.push({ ...token });
  }
  return out;
}

const SAID = { filler: "filler", repeat: "said again" };

/**
 * Three voices, one job each: yellow is how you said it, red is what is missing,
 * and the quiet margin names the parts of your answer.
 */
export default function MarkedAnswer({ transcript, speech, structure, notes, animate = false }: Props) {
  const tokens = speech?.tokens ?? transcript.split(/\s+/).map((text) => ({ text }));
  const rows: Row[] = structure ? marginRows(tokens, transcript, structure.sentenceParts) : [{ labels: [], tokens }];
  const missing = structure ? missingParts(structure) : [];

  let marks = 0;
  const next = () => ({ "--pen": `${Math.min(marks++, 14) * 90}ms` }) as CSSProperties;

  const margin = "whitespace-nowrap text-right text-base leading-9";
  const line = "border-l border-line pl-3.5 sm:pl-6";
  const grid = structure ? "grid grid-cols-[4.9rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-x-5" : "";

  return (
    <div className={`${animate ? "marking " : ""}${grid} text-xl leading-9 [overflow-wrap:anywhere]`}>
      {rows.map((row, r) => (
        <Fragment key={r}>
          {structure && (
            <p className={`${margin} text-soft`}>{row.labels.map((key) => <span key={key} className="block">{key}</span>)}</p>
          )}
          <p className={structure ? line : ""}>
            {groups(row.tokens).map((group, i) => (
              <Fragment key={i}>
                {group.pause && (
                  <><mark style={next()} className="mark whitespace-nowrap">{group.pause}s silence</mark>{" "}</>
                )}
                {group.mark ? (
                  <mark style={next()} className="mark">
                    {group.text}
                    <span className="sr-only"> ({SAID[group.mark]})</span>
                  </mark>
                ) : (
                  group.text
                )}{" "}
              </Fragment>
            ))}
          </p>
        </Fragment>
      ))}

      {(notes.length > 0 || missing.length > 0) && (
        <>
          {structure && (
            <p className={`${margin} font-semibold text-red`}>
              {missing.map((key) => <span key={key} className="block">{key}?</span>)}
            </p>
          )}
          <div className={`${structure ? line : "mt-3"} space-y-2 font-pen text-[1.85rem] leading-9 text-red`}>
            {notes.map((note) => <p key={note}>{note}</p>)}
          </div>
        </>
      )}
    </div>
  );
}
