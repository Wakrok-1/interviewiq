"use client";

import { Check, X } from "lucide-react";
import type { BodyReport } from "@/lib/body";
import { STAR_KEYS, type AIFeedback } from "@/lib/feedback";
import { totalScore } from "@/lib/score";
import type { SpeechReport } from "@/lib/speech";
import MarkedTranscript from "./MarkedTranscript";

interface Props {
  transcript: string;
  aiFeedback: AIFeedback | null;
  analyzing: boolean;
  error: string;
  onRetry: () => void;
  speech: SpeechReport | null;
  body: BodyReport | null;
}

function scoreColor(score: number) {
  if (score >= 75) return { text: "text-green-300", bar: "bg-green-400" };
  if (score >= 50) return { text: "text-yellow-300", bar: "bg-yellow-400" };
  return { text: "text-red-300", bar: "bg-red-400" };
}

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h3 className="text-sm font-semibold text-white mb-1.5">{title}</h3>
      <ul className="space-y-1.5 list-disc pl-5 text-sm text-gray-200 marker:text-gray-500">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </section>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="bg-gray-800 rounded-lg p-3">
      <dt className="text-gray-300 text-sm">{label}</dt>
      <dd className="font-semibold text-white">{value}</dd>
      {note && <dd className="text-sm text-gray-300 mt-0.5">{note}</dd>}
    </div>
  );
}

function length(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function paceNote(pace: number) {
  if (pace > 170) return "Fast. Slow down a little.";
  if (pace < 100) return "Slow. Try a little faster.";
  return "Easy to follow";
}

export default function FeedbackPanel({ transcript, aiFeedback, analyzing, error, onRetry, speech, body }: Props) {
  const score = aiFeedback && totalScore(aiFeedback, speech?.fluency ?? null);
  const star = aiFeedback?.starComponents;

  return (
    <div className="bg-gray-900 rounded-xl p-5 border border-gray-800 space-y-6">
      {analyzing && (
        <p role="status" className="text-sm text-blue-300">Reading your answer...</p>
      )}

      {error && (
        <div role="alert" className="border border-red-800 bg-red-950 rounded-lg p-4 space-y-3">
          <p className="text-sm text-red-200">{error} Your answer is saved below.</p>
          <button
            onClick={onRetry}
            className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 transition-colors"
          >
            Get feedback again
          </button>
        </div>
      )}

      {aiFeedback && score && (
        <>
          <section>
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="font-semibold text-white">Your score</h2>
              <p className={`text-2xl font-bold ${scoreColor(score.overall).text}`}>{score.overall}/100</p>
            </div>
            <ul className="space-y-3">
              {score.parts.map((part) => (
                <li key={part.label} className="text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-200">
                      {part.label} <span className="text-gray-400">({part.weight}% of the score)</span>
                    </span>
                    <span className="font-semibold text-white">{part.score}</span>
                  </div>
                  <div className="bg-gray-700 rounded-full h-1.5 mt-1.5" aria-hidden>
                    <div className={`h-1.5 rounded-full ${scoreColor(part.score).bar}`} style={{ width: `${part.score}%` }} />
                  </div>
                </li>
              ))}
            </ul>
            {speech?.fluency == null && (
              <p className="text-sm text-gray-300 mt-3">
                {speech ? "Your answer was too short to judge fluency" : "Fluency could not be measured this time"}, so it is not in the score.
              </p>
            )}
          </section>

          {star && (
            <section>
              <h3 className="text-sm font-semibold text-white mb-2">STAR structure</h3>
              <ul className="grid grid-cols-2 gap-2">
                {STAR_KEYS.map((key) => (
                  <li
                    key={key}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                      star[key] ? "bg-green-950 text-green-300" : "bg-red-950 text-red-300"
                    }`}
                  >
                    {star[key] ? <Check size={16} aria-hidden /> : <X size={16} aria-hidden />}
                    <span className="capitalize">{key}</span>
                    <span className="sr-only">{star[key] ? "found" : "missing"}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <List title="What worked" items={aiFeedback.strengths} />
          <List title="What to improve" items={aiFeedback.improvements} />
          <List title="Try this next" items={aiFeedback.tip ? [aiFeedback.tip] : []} />
        </>
      )}

      <section>
        <h3 className="text-sm font-semibold text-white mb-2">Your answer, as you said it</h3>
        <MarkedTranscript transcript={transcript} speech={speech} />
      </section>

      <dl className="grid grid-cols-2 gap-2">
        {speech && (
          <>
            <Fact
              label="Length"
              value={length(speech.seconds)}
              note={speech.words < 30 ? "Short. Add an example." : `${speech.words} words`}
            />
            <Fact
              label="Pace"
              value={speech.pace === null ? "Too short to tell" : `${speech.pace} words a minute`}
              note={speech.pace === null ? undefined : paceNote(speech.pace)}
            />
          </>
        )}
        <Fact
          label="Looking at the camera"
          value={body?.eyeContact == null ? "Not measured" : `${body.eyeContact}% of your answer`}
        />
        <Fact
          label="Sitting well"
          value={body?.posture == null ? "Not measured" : `${body.posture}% of your answer`}
        />
      </dl>
    </div>
  );
}
