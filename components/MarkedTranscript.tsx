import { Fragment } from "react";
import type { SpeechReport } from "@/lib/speech";

const MARKS = {
  filler: { name: "filler", className: "bg-yellow-900 text-yellow-100" },
  repeat: { name: "repeated", className: "bg-purple-900 text-purple-100 line-through decoration-purple-300" },
};
const PAUSE = "border border-blue-700 text-blue-200";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The answer with fillers, repeated words and long pauses marked where they happened. */
export default function MarkedTranscript({ transcript, speech }: { transcript: string; speech: SpeechReport | null }) {
  if (!speech) return <p className="text-gray-200 leading-relaxed">{transcript}</p>;

  const clean = speech.fillers + speech.repeats + speech.pauses === 0;
  return (
    <div className="space-y-3">
      <p className="text-gray-200 leading-loose">
        {speech.tokens.map((token, i) => (
          <Fragment key={i}>
            {token.pause && (
              <><span className={`rounded px-1.5 py-0.5 text-sm whitespace-nowrap ${PAUSE}`}>{token.pause}s pause</span>{" "}</>
            )}
            {token.mark ? (
              <mark className={`rounded px-1 py-0.5 ${MARKS[token.mark].className}`}>
                {token.text}
                <span className="sr-only"> ({MARKS[token.mark].name})</span>
              </mark>
            ) : (
              token.text
            )}{" "}
          </Fragment>
        ))}
      </p>
      {clean ? (
        <p className="text-sm text-gray-300">No fillers, repeated words or long pauses found.</p>
      ) : (
        <ul className="flex flex-wrap gap-2 text-sm">
          {speech.fillers > 0 && (
            <li className={`rounded px-2 py-1 ${MARKS.filler.className}`}>{count(speech.fillers, "filler", "fillers")}</li>
          )}
          {speech.repeats > 0 && (
            <li className="rounded px-2 py-1 bg-purple-900 text-purple-100">{count(speech.repeats, "repeat", "repeats")}</li>
          )}
          {speech.pauses > 0 && (
            <li className={`rounded px-2 py-1 ${PAUSE}`}>{count(speech.pauses, "long pause", "long pauses")}</li>
          )}
        </ul>
      )}
    </div>
  );
}
