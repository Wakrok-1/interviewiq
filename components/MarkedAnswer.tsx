import { Fragment, type CSSProperties, type ReactNode } from "react";
import { missingParts, type StarKey } from "@/lib/feedback";
import { marginRows, type Row } from "@/lib/sentences";
import type { SpeechReport, Token } from "@/lib/speech";

interface Props {
  transcript: string;
  speech: SpeechReport | null;
  /** null while the answer is still being read, or when STAR does not fit the question */
  parts: StarKey[][] | null;
  /** Written by hand under the answer */
  notes: string[];
  /** Draw the marks one by one */
  animate?: boolean;
}

const CIRCLES = [
  "M42 4C22 0 4 8 3 21C2 34 20 38 36 36C52 34 59 25 56 15C53 6 38 2 22 5",
  "M20 5C6 9 1 20 6 29C12 38 34 39 47 33C60 27 59 12 47 6C37 1 22 3 12 9",
];

function Circled({ children, turn, style }: { children: ReactNode; turn: number; style: CSSProperties }) {
  return (
    <span className="relative mx-1.5 inline-block">
      {children}
      <svg
        aria-hidden
        viewBox="0 0 60 40"
        preserveAspectRatio="none"
        style={style}
        className="pen-draw absolute -left-2 -top-0.5 h-[calc(100%+2px)] w-[calc(100%+1rem)] overflow-visible"
      >
        <path d={CIRCLES[turn % 2]} fill="none" stroke="var(--color-red)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <span className="sr-only"> (filler)</span>
    </span>
  );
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

/** Your answer with the marks of a red pen: circled, crossed out, timed and labelled. */
export default function MarkedAnswer({ transcript, speech, parts, notes, animate = false }: Props) {
  const tokens = speech?.tokens ?? transcript.split(/\s+/).map((text) => ({ text }));
  const rows: Row[] = parts ? marginRows(tokens, transcript, parts) : [{ labels: [], tokens }];
  const missing = missingParts(parts);

  let marks = 0;
  const next = () => ({ "--pen": `${Math.min(marks++, 14) * 140}ms` }) as CSSProperties;

  const label = (text: string, style: CSSProperties) => (
    <span key={text} style={style} className="pen-draw block">{text}</span>
  );
  const margin = "whitespace-nowrap font-pen text-[1.45rem] leading-9 text-red text-right sm:text-[1.75rem]";
  const line = "border-l border-red-faint pl-3.5 sm:pl-6";
  const grid = parts ? "grid grid-cols-[4.6rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-x-5" : "";

  return (
    <div className={`${animate ? "marking " : ""}${grid} text-xl leading-9 [overflow-wrap:anywhere]`}>
      {rows.map((row, r) => (
        <Fragment key={r}>
          {parts && <p className={margin}>{row.labels.map((key) => label(key, next()))}</p>}
          <p className={parts ? line : ""}>
            {groups(row.tokens).map((group, i) => (
              <Fragment key={i}>
                {group.pause && (
                  <>
                    <span
                      style={next()}
                      className="pen-draw mx-1 inline-block whitespace-nowrap border-b-[2.5px] border-red px-2.5 font-pen text-[1.45rem] leading-6 text-red"
                    >
                      {group.pause} seconds<span className="sr-only"> of silence</span>
                    </span>{" "}
                  </>
                )}
                {group.mark === "filler" ? (
                  <Circled turn={marks} style={next()}>{group.text}</Circled>
                ) : group.mark === "repeat" ? (
                  <span style={next()} className="pen-strike">
                    {group.text}
                    <span className="sr-only"> (said again)</span>
                  </span>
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
          {parts && <p className={margin}>{missing.map((key) => label(`${key}?`, next()))}</p>}
          <div className={`${parts ? line : "mt-3"} space-y-2 pt-1 font-pen text-[1.85rem] leading-8 text-red`}>
            {notes.map((note) => <p key={note} style={next()} className="pen-draw">{note}</p>)}
          </div>
        </>
      )}
    </div>
  );
}
