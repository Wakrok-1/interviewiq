import type { ReactNode } from "react";
import { KINDS, questionKind } from "@/lib/question-kind";
import { averageShare, turnScore, type Point, type Summary, type Turn } from "@/lib/interview";
import MarkedAnswer from "./MarkedAnswer";
import PenScore from "./PenScore";

interface Props {
  title: string;
  date?: string;
  score: number;
  summary: Summary;
  turns: Turn[];
  children: ReactNode;
}

function Proof({ point }: { point: Point }) {
  if (!point.quote) return point.answer ? <p className="mt-1 text-soft">Answer {point.answer}</p> : null;
  return (
    <p className="mt-1 text-soft">
      You said: &ldquo;{point.quote}&rdquo; <span className="whitespace-nowrap">(answer {point.answer})</span>
    </p>
  );
}

const SHOWN = { yes: "You showed it", partly: "Partly", no: "Not yet" };

export default function InterviewReport({ title, date, score, summary, turns, children }: Props) {
  const eyes = averageShare(turns, "eyeContact");
  const posture = averageShare(turns, "posture");
  const slips = turns.reduce((n, t) => n + (t.speech ? t.speech.fillers + t.speech.repeats + t.speech.pauses : 0), 0);
  const spoken = turns.reduce((n, t) => n + (t.speech?.words ?? 0), 0);

  return (
    <article>
      <header className="flex items-start justify-between gap-5">
        <div>
          <h1 className="text-balance text-[1.6rem] font-semibold leading-tight tracking-[-0.01em] sm:text-[2.4rem]">{title}</h1>
          {date && <p className="mt-1 text-soft">{date}</p>}
        </div>
        <PenScore score={score} />
      </header>
      <p className="mt-5 max-w-2xl text-xl leading-relaxed">{summary.summary}</p>

      <div className="mt-10 grid gap-x-16 gap-y-10 lg:grid-cols-2">
        <section>
          <h2 className="border-t border-ink pt-3 text-xl font-semibold">Work on this</h2>
          {summary.weaknesses.length === 0 && <p className="mt-3">Nothing big. Practise a harder job ad next.</p>}
          <ol className="mt-3 space-y-6">
            {summary.weaknesses.map((point) => (
              <li key={point.text}>
                <p className="font-semibold">{point.text}</p>
                <Proof point={point} />
                {point.fix && <p className="mt-2 font-pen text-[1.7rem] leading-8 text-red">{point.fix}</p>}
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="border-t border-ink pt-3 text-xl font-semibold">Your strengths</h2>
          {summary.strengths.length === 0 && (
            <p className="mt-3">Nothing stood out yet. Longer answers with one real example will change that.</p>
          )}
          <ul className="mt-3 space-y-6">
            {summary.strengths.map((point) => (
              <li key={point.text}>
                <p className="font-semibold">{point.text}</p>
                <Proof point={point} />
              </li>
            ))}
          </ul>
        </section>

        {summary.requirements.length > 0 && (
          <section>
            <h2 className="border-t border-ink pt-3 text-xl font-semibold">What this job asks for</h2>
            <dl className="mt-2">
              {summary.requirements.map((r) => (
                <div key={r.need} className="flex items-baseline justify-between gap-5 py-1.5">
                  <dt className="min-w-0 [overflow-wrap:anywhere]">{r.need}</dt>
                  <dd className={`shrink-0 ${r.shown === "no" ? "font-semibold text-red" : r.shown === "yes" ? "font-semibold" : "text-soft"}`}>
                    {SHOWN[r.shown]}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <section>
          <h2 className="border-t border-ink pt-3 text-xl font-semibold">How you came across</h2>
          <dl className="mt-2">
            {[
              ["Slips such as um, repeats and long silences", spoken ? `${slips} in ${spoken} words` : "Not measured"],
              ["Looking at the camera", eyes === null ? "Not measured" : `${eyes}% of the time`],
              ["Sitting straight", posture === null ? "Not measured" : `${posture}% of the time`],
            ].map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-5 py-1.5">
                <dt>{label}</dt>
                <dd className={`shrink-0 ${value === "Not measured" ? "text-soft" : "font-semibold"}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="mt-12">
        <h2 className="border-t border-ink pt-3 text-xl font-semibold">Every answer</h2>
        <p className="mt-1 text-soft">The total is the average. Open one to see it marked.</p>
        <div className="mt-3">
          {turns.map((turn, i) => (
            <details key={i} className="group border-b border-line">
              <summary className="flex min-h-14 cursor-pointer items-baseline gap-4 py-3">
                <span className="text-soft">{i + 1}</span>
                <span className="min-w-0 flex-1 font-semibold underline decoration-line underline-offset-4 group-open:no-underline">
                  {turn.question}
                </span>
                <span className="shrink-0">
                  <b className="font-semibold">{turnScore(turn)}</b><span className="text-soft">/100</span>
                </span>
              </summary>
              <div className="max-w-2xl pb-8 pt-2">
                {!turn.feedback && (
                  <p className="mb-4">
                    {turn.transcript ? "Too short to mark, so it counts as 0." : "No answer, so it counts as 0."}{" "}
                    {KINDS[turn.step === "followup" ? "followup" : questionKind(turn.question)].help}
                  </p>
                )}
                {turn.transcript && (
                  <MarkedAnswer
                    transcript={turn.transcript}
                    speech={turn.speech}
                    structure={turn.feedback}
                    notes={turn.feedback?.improvements ?? []}
                  />
                )}
              </div>
            </details>
          ))}
        </div>
      </section>
      <div className="mt-10">{children}</div>
    </article>
  );
}
